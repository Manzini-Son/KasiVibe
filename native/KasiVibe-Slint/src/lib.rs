use reqwest::{Url, blocking::Client};
use serde::{Deserialize, Serialize};
use slint::{ComponentHandle, Model, ModelRc, VecModel, Weak};
use std::{
    fs::{self, OpenOptions},
    io::{Read, Write},
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
    time::{Duration, SystemTime, UNIX_EPOCH},
};

#[cfg(not(target_os = "android"))]
use std::time::Instant;

slint::include_modules!();

const RELEASE_REPOSITORY: &str = "Manzini-Son/KasiVibe";
const MAX_MEDIA_BYTES: u64 = 50 * 1024 * 1024;
const MAX_INLINE_IMAGE_BYTES: u64 = 5 * 1024 * 1024;
const MAX_INLINE_AVATAR_BYTES: u64 = 2 * 1024 * 1024;
const MAX_INLINE_PREVIEWS: usize = 6;
const MAX_AVATAR_PREVIEWS: usize = 20;

fn shared_api_client() -> Result<Client, String> {
    static CLIENT: std::sync::OnceLock<Result<Client, String>> = std::sync::OnceLock::new();
    CLIENT
        .get_or_init(|| {
            Client::builder()
                .timeout(Duration::from_secs(20))
                .build()
                .map_err(|error| format!("Could not initialize HTTP client: {error}"))
        })
        .clone()
}

fn shared_media_client() -> Result<Client, String> {
    static CLIENT: std::sync::OnceLock<Result<Client, String>> = std::sync::OnceLock::new();
    CLIENT
        .get_or_init(|| {
            Client::builder()
                .timeout(Duration::from_secs(60))
                .redirect(reqwest::redirect::Policy::none())
                .build()
                .map_err(|error| format!("Could not initialize media HTTP client: {error}"))
        })
        .clone()
}

fn bundled_public_setting(name: &str) -> Option<&'static str> {
    match name {
        "EXPO_PUBLIC_SUPABASE_URL" => option_env!("EXPO_PUBLIC_SUPABASE_URL"),
        "EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY" => {
            option_env!("EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY")
        }
        "EXPO_PUBLIC_SUPABASE_ANON_KEY" => option_env!("EXPO_PUBLIC_SUPABASE_ANON_KEY"),
        "EXPO_PUBLIC_R2_PUBLIC_BASE_URL" => option_env!("EXPO_PUBLIC_R2_PUBLIC_BASE_URL"),
        "EXPO_PUBLIC_R2_MEDIA_API_URL" => option_env!("EXPO_PUBLIC_R2_MEDIA_API_URL"),
        _ => None,
    }
}

#[derive(Deserialize)]
struct GitHubRelease {
    tag_name: String,
    html_url: String,
    draft: bool,
    prerelease: bool,
}

#[derive(Deserialize)]
struct AuthResponse {
    access_token: String,
    #[serde(default)]
    refresh_token: String,
    #[serde(default)]
    expires_in: u64,
    user: AuthenticatedUser,
}

#[derive(Deserialize)]
struct SignupResponse {
    #[serde(default)]
    access_token: String,
    #[serde(default)]
    refresh_token: String,
    #[serde(default)]
    expires_in: u64,
    #[serde(default)]
    user: Option<AuthenticatedUser>,
    #[serde(default)]
    id: Option<String>,
}

#[derive(Deserialize)]
struct AuthenticatedUser {
    id: String,
}

#[derive(Deserialize)]
struct Profile {
    id: String,
    #[serde(default)]
    display_name: Option<String>,
    #[serde(default)]
    handle: Option<String>,
    #[serde(default)]
    bio: Option<String>,
    #[serde(default)]
    kasi: Option<String>,
    #[serde(default)]
    country: Option<String>,
    #[serde(default)]
    avatar_url: Option<String>,
    #[serde(default)]
    followers_count: u64,
    #[serde(default)]
    following_count: u64,
    #[serde(default)]
    posts_count: u64,
}

#[derive(Deserialize)]
struct Post {
    id: String,
    author_id: String,
    #[serde(default)]
    content: String,
    #[serde(default)]
    hashtags: Vec<String>,
    #[serde(default)]
    media_type: Option<String>,
    #[serde(default)]
    media_url: Option<String>,
    #[serde(default)]
    sharp_count: u64,
    #[serde(default)]
    boza_count: u64,
    #[serde(default)]
    heart_count: u64,
    #[serde(default)]
    comments_count: u64,
    #[serde(default)]
    views_count: u64,
}

#[derive(Deserialize)]
struct PostReaction {
    post_id: String,
    reaction_type: String,
}

#[derive(Deserialize)]
struct BlockedUser {
    blocked_id: String,
}

struct FeedData {
    session: AuthSession,
    viewer_id: String,
    viewer_name: String,
    viewer_avatar_url: String,
    viewer_handle: String,
    viewer_bio: String,
    viewer_kasi: String,
    viewer_country: String,
    viewer_followers_count: u64,
    viewer_following_count: u64,
    viewer_posts_count: u64,
    posts: Vec<FeedPostData>,
    profiles: Vec<CommunityProfileData>,
    suggested_profiles: Vec<SuggestedProfileData>,
    trending_topics: Vec<TrendingTopic>,
}

#[derive(Clone, Deserialize, Serialize)]
struct AuthSession {
    supabase_url: String,
    publishable_key: String,
    access_token: String,
    refresh_token: String,
    expires_at: u64,
    user_id: String,
}

#[derive(Clone)]
struct CommunityProfileData {
    id: String,
    name: String,
    handle: String,
    bio: String,
    kasi: String,
    country: String,
    avatar_url: String,
    followers_count: u64,
    following_count: u64,
    posts_count: u64,
}

struct SuggestedProfileData {
    id: String,
    name: String,
    handle: String,
    initial: String,
    avatar_url: String,
}

enum AuthFlowResult {
    SignedIn(FeedData),
    EmailConfirmationRequired(String),
}

struct FeedPostData {
    id: String,
    author_id: String,
    author: String,
    handle: String,
    author_location: String,
    content: String,
    hashtags: Vec<String>,
    engagement_score: i32,
    search_text: String,
    media_label: String,
    media_url: String,
    media_type: String,
    author_avatar_url: String,
    sharp_count: u64,
    boza_count: u64,
    heart_count: u64,
    comments_count: u64,
    views_count: u64,
    has_boza: bool,
    has_heart: bool,
}

#[derive(Deserialize)]
struct PostCommentRow {
    id: String,
    author_id: String,
    content: String,
    created_at: String,
}

#[derive(Clone)]
struct PostCommentData {
    id: String,
    author: String,
    handle: String,
    avatar_url: String,
    content: String,
    time: String,
}

#[derive(Deserialize)]
struct DirectMessageRow {
    id: String,
    sender_id: String,
    recipient_id: String,
    content: String,
    #[serde(default)]
    read_at: Option<String>,
    created_at: String,
}

#[derive(Clone)]
struct MessageConversationData {
    peer_id: String,
    peer_name: String,
    peer_handle: String,
    peer_avatar_url: String,
    content: String,
    time: String,
    unread_count: u64,
}

#[derive(Clone)]
struct ConversationMessageData {
    id: String,
    sender_id: String,
    sender_name: String,
    sender_avatar_url: String,
    content: String,
    time: String,
}

struct MessageInboxData {
    conversations: Vec<MessageConversationData>,
    unread_count: u64,
}

#[derive(Default)]
struct VideoPlaybackManager {
    generation: u64,
    cached_paths: std::collections::HashMap<String, PathBuf>,
    #[cfg(not(target_os = "android"))]
    active_audio: Option<(String, std::process::Child)>,
    #[cfg(not(target_os = "android"))]
    active_video: Option<std::process::Child>,
    #[cfg(not(target_os = "android"))]
    active_post_id: Option<String>,
    #[cfg(not(target_os = "android"))]
    position_seconds: f64,
    #[cfg(not(target_os = "android"))]
    playback_started_at: Option<Instant>,
    #[cfg(not(target_os = "android"))]
    paused: bool,
    #[cfg(not(target_os = "android"))]
    restart_requested: bool,
}

impl VideoPlaybackManager {
    fn stop_audio(&mut self) {
        #[cfg(not(target_os = "android"))]
        if let Some((_, mut child)) = self.active_audio.take() {
            let _ = child.kill();
            let _ = child.wait();
        }
    }

    #[cfg(not(target_os = "android"))]
    fn stop_video(&mut self) {
        if let Some(mut child) = self.active_video.take() {
            let _ = child.kill();
            let _ = child.wait();
        }
    }

    fn stop_all(&mut self) {
        self.generation = self.generation.saturating_add(1);
        self.stop_audio();
        #[cfg(not(target_os = "android"))]
        {
            self.stop_video();
            self.active_post_id = None;
            self.position_seconds = 0.0;
            self.playback_started_at = None;
            self.paused = false;
            self.restart_requested = false;
        }
    }
}

impl Drop for VideoPlaybackManager {
    fn drop(&mut self) {
        self.stop_all();
    }
}
#[derive(Clone, Default)]
struct MessagePollState {
    inbox_open: bool,
    peer_id: Option<String>,
}

#[derive(Debug, PartialEq, Eq)]
enum UpdateCheck {
    Current,
    Available { version: String, url: String },
    Failed(String),
}

fn normalize_setting(value: String) -> Option<String> {
    let trimmed = value
        .trim()
        .trim_matches(|character| character == '"' || character == '\'')
        .trim()
        .to_string();
    if trimmed.is_empty() {
        None
    } else {
        Some(trimmed)
    }
}

fn read_setting(name: &str) -> Option<String> {
    std::env::var(name)
        .ok()
        .and_then(normalize_setting)
        .or_else(|| {
            bundled_public_setting(name)
                .map(str::to_owned)
                .and_then(normalize_setting)
        })
}

fn required_setting(primary: &str, fallback: Option<&str>, label: &str) -> Result<String, String> {
    read_setting(primary)
        .or_else(|| fallback.and_then(read_setting))
        .ok_or_else(|| format!("{label} is not configured. Set {primary} before starting the app."))
}

fn load_dotenv_file(path: &std::path::Path) {
    let Ok(contents) = std::fs::read_to_string(path) else {
        return;
    };

    for line in contents.lines() {
        let line = line.trim();
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        let Some((key, value)) = line.split_once('=') else {
            continue;
        };
        let key = key.trim();
        if key.is_empty() || std::env::var_os(key).is_some() {
            continue;
        }
        let value = value
            .trim()
            .trim_matches(|character| character == '"' || character == '\'');
        if !value.is_empty() {
            // SAFETY: the native app sets process-wide configuration once, before any worker threads start.
            unsafe {
                std::env::set_var(key, value);
            }
        }
    }
}

fn load_local_environment() {
    let mut candidates = vec![
        std::env::current_dir()
            .ok()
            .map(|path| path.join(".env.local")),
    ];

    if let Ok(executable) = std::env::current_exe() {
        if let Some(executable_dir) = executable.parent() {
            candidates.push(Some(executable_dir.join(".env.local")));
            let mut directory = Some(executable_dir);
            while let Some(current) = directory {
                candidates.push(Some(current.join(".env.local")));
                directory = current.parent();
            }
        }
    }

    if let Ok(current_dir) = std::env::current_dir() {
        let mut directory = Some(current_dir.as_path());
        while let Some(current) = directory {
            candidates.push(Some(current.join(".env.local")));
            directory = current.parent();
        }
    }

    let mut loaded = std::collections::HashSet::new();
    for candidate in candidates.into_iter().flatten() {
        if loaded.insert(candidate.clone()) {
            load_dotenv_file(&candidate);
        }
    }
}

fn supabase_client() -> Result<(String, String, Client), String> {
    let supabase_url = required_setting("EXPO_PUBLIC_SUPABASE_URL", None, "Supabase URL")?
        .trim_end_matches('/')
        .to_string();
    let publishable_key = required_setting(
        "EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
        Some("EXPO_PUBLIC_SUPABASE_ANON_KEY"),
        "Supabase publishable key",
    )?;
    let client = shared_api_client()?;

    Ok((supabase_url, publishable_key, client))
}

fn is_supabase_configured() -> bool {
    required_setting("EXPO_PUBLIC_SUPABASE_URL", None, "Supabase URL").is_ok()
        && required_setting(
            "EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
            Some("EXPO_PUBLIC_SUPABASE_ANON_KEY"),
            "Supabase publishable key",
        )
        .is_ok()
}

fn sign_in_and_load_feed(email: &str, password: &str) -> Result<FeedData, String> {
    let (supabase_url, publishable_key, client) = supabase_client()?;
    let response = client
        .post(format!("{supabase_url}/auth/v1/token?grant_type=password"))
        .header("apikey", &publishable_key)
        .json(&serde_json::json!({
            "email": email.trim(),
            "password": password,
        }))
        .send()
        .map_err(|error| format!("Could not connect to Supabase Auth: {error}"))?;
    if !response.status().is_success() {
        let status = response.status();
        let body = response.text().unwrap_or_default();
        let detail = serde_json::from_str::<serde_json::Value>(&body)
            .ok()
            .and_then(|json| {
                json.get("error_description")
                    .or_else(|| json.get("msg"))
                    .or_else(|| json.get("message"))
                    .and_then(|value| value.as_str())
                    .map(str::to_owned)
            })
            .filter(|text| !text.trim().is_empty())
            .unwrap_or_else(|| format!("HTTP {status}"));
        return Err(format!("Sign-in failed: {detail}"));
    }
    let auth_response = response
        .json::<AuthResponse>()
        .map_err(|error| format!("Could not read the sign-in response: {error}"))?;

    load_feed_for_session(supabase_url, publishable_key, client, auth_response)
}

fn load_feed_for_session(
    supabase_url: String,
    publishable_key: String,
    client: Client,
    auth_response: AuthResponse,
) -> Result<FeedData, String> {
    let auth = format!("Bearer {}", auth_response.access_token);
    let session = AuthSession {
        supabase_url: supabase_url.clone(),
        publishable_key: publishable_key.clone(),
        access_token: auth_response.access_token.clone(),
        refresh_token: auth_response.refresh_token.clone(),
        expires_at: SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_err(|error| format!("Could not read the system clock: {error}"))?
            .as_secs()
            .saturating_add(auth_response.expires_in),
        user_id: auth_response.user.id.clone(),
    };
    let headers = |builder: reqwest::blocking::RequestBuilder| {
        builder
            .header("apikey", &publishable_key)
            .header("Authorization", &auth)
    };

    let profiles = headers(client.get(format!("{supabase_url}/rest/v1/profiles")))
        .query(&[
            (
                "select",
                "id,display_name,handle,bio,kasi,country,avatar_url,followers_count,following_count,posts_count",
            ),
            ("limit", "500"),
        ])
        .send()
        .map_err(|error| format!("Could not load profiles: {error}"))?
        .error_for_status()
        .map_err(|error| format!("Could not load profiles: {error}"))?
        .json::<Vec<Profile>>()
        .map_err(|error| format!("Could not read profiles: {error}"))?;

    let blocked_users = headers(client.get(format!("{supabase_url}/rest/v1/user_blocks")))
        .query(&[
            ("select", "blocked_id"),
            ("blocker_id", &format!("eq.{}", auth_response.user.id)),
        ])
        .send()
        .map_err(|error| format!("Could not load blocked accounts: {error}"))?
        .error_for_status()
        .map_err(|error| format!("Could not load blocked accounts: {error}"))?
        .json::<Vec<BlockedUser>>()
        .map_err(|error| format!("Could not read blocked accounts: {error}"))?;
    let blocked_ids = blocked_users
        .into_iter()
        .map(|user| user.blocked_id)
        .collect::<std::collections::HashSet<_>>();
    let profiles = profiles
        .into_iter()
        .filter(|profile| !blocked_ids.contains(&profile.id))
        .map(|profile| (profile.id.clone(), profile))
        .collect::<std::collections::HashMap<_, _>>();
    let community_profiles = profiles
        .values()
        .map(|profile| CommunityProfileData {
            id: profile.id.clone(),
            name: profile
                .display_name
                .as_deref()
                .unwrap_or("KasiVibe member")
                .to_string(),
            handle: profile.handle.as_deref().unwrap_or("").to_string(),
            bio: profile.bio.as_deref().unwrap_or("").to_string(),
            kasi: profile.kasi.as_deref().unwrap_or("").to_string(),
            country: profile.country.as_deref().unwrap_or("").to_string(),
            avatar_url: profile.avatar_url.as_deref().unwrap_or("").to_string(),
            followers_count: profile.followers_count,
            following_count: profile.following_count,
            posts_count: profile.posts_count,
        })
        .collect::<Vec<_>>();
    let mut suggested_profiles = profiles
        .values()
        .filter(|profile| profile.id != auth_response.user.id)
        .map(|profile| {
            let name = profile.display_name.as_deref().unwrap_or("KasiVibe member");
            let initial = name
                .chars()
                .next()
                .unwrap_or('K')
                .to_uppercase()
                .to_string();
            SuggestedProfileData {
                id: profile.id.clone(),
                name: name.to_string(),
                handle: profile.handle.as_deref().unwrap_or("").to_string(),
                initial,
                avatar_url: profile.avatar_url.as_deref().unwrap_or("").to_string(),
            }
        })
        .collect::<Vec<_>>();
    suggested_profiles.sort_by(|left, right| left.name.cmp(&right.name));
    suggested_profiles.truncate(4);

    let posts = headers(client.get(format!("{supabase_url}/rest/v1/posts")))
        .query(&[
            ("select", "id,author_id,content,hashtags,media_type,media_url,sharp_count,boza_count,heart_count,comments_count,views_count"),
            ("order", "created_at.desc"),
            ("limit", "100"),
        ])
        .send()
        .map_err(|error| format!("Could not load the feed: {error}"))?
        .error_for_status()
        .map_err(|error| format!("Could not load the feed: {error}"))?
        .json::<Vec<Post>>()
        .map_err(|error| format!("Could not read the feed: {error}"))?;

    let mut reactions_by_post =
        std::collections::HashMap::<String, std::collections::HashSet<String>>::new();
    if !posts.is_empty() {
        let post_ids = posts
            .iter()
            .map(|post| post.id.as_str())
            .collect::<Vec<_>>()
            .join(",");
        let post_filter = format!("in.({post_ids})");
        let reactions = headers(client.get(format!("{supabase_url}/rest/v1/post_reactions")))
            .query(&[
                ("select", "post_id,reaction_type"),
                ("post_id", post_filter.as_str()),
                ("user_id", &format!("eq.{}", auth_response.user.id)),
                ("limit", "200"),
            ])
            .send()
            .map_err(|error| format!("Could not load your feed reactions: {error}"))?
            .error_for_status()
            .map_err(|error| format!("Could not load your feed reactions: {error}"))?
            .json::<Vec<PostReaction>>()
            .map_err(|error| format!("Could not read your feed reactions: {error}"))?;
        for reaction in reactions {
            reactions_by_post
                .entry(reaction.post_id)
                .or_default()
                .insert(reaction.reaction_type);
        }
    }

    let feed_posts: Vec<FeedPostData> = posts
        .into_iter()
        .filter_map(|post| {
            let profile = profiles.get(&post.author_id)?;
            let reactions = reactions_by_post.get(&post.id);
            let (media_label, media_type, media_url) =
                match (post.media_type.as_deref(), post.media_url.as_deref()) {
                    (Some(media_type @ ("video" | "image")), Some(url)) => (
                        if media_type == "video" {
                            "Video attachment"
                        } else {
                            "Image attachment"
                        },
                        media_type,
                        url,
                    ),
                    _ => ("", "", ""),
                };
            let author = profile
                .display_name
                .as_deref()
                .unwrap_or("KasiVibe member")
                .to_string();
            let handle = profile.handle.as_deref().unwrap_or("").to_string();
            let author_location = [profile.kasi.as_deref(), profile.country.as_deref()]
                .into_iter()
                .flatten()
                .map(str::trim)
                .filter(|value| !value.is_empty())
                .collect::<Vec<_>>()
                .join(", ");
            let hashtags_text = post.hashtags.join(" ");
            let search_text = [
                post.content.as_str(),
                author.as_str(),
                handle.as_str(),
                hashtags_text.as_str(),
            ]
            .join(" ")
            .to_lowercase();
            Some(FeedPostData {
                id: post.id,
                author_id: post.author_id,
                author,
                handle,
                author_location,
                content: post.content,
                hashtags: post.hashtags.clone(),
                engagement_score: post
                    .sharp_count
                    .saturating_add(post.boza_count)
                    .min(i32::MAX as u64) as i32,
                search_text,
                media_label: media_label.to_string(),
                media_url: media_url.to_string(),
                media_type: media_type.to_string(),
                author_avatar_url: profile.avatar_url.as_deref().unwrap_or("").to_string(),
                sharp_count: post.sharp_count,
                boza_count: post.boza_count,
                heart_count: post.heart_count,
                comments_count: post.comments_count,
                views_count: post.views_count,
                has_boza: reactions.is_some_and(|values| values.contains("boza")),
                has_heart: reactions.is_some_and(|values| values.contains("heart")),
            })
        })
        .collect();

    let viewer = profiles.get(&auth_response.user.id);
    let viewer_name = viewer
        .and_then(|profile| profile.display_name.as_deref())
        .unwrap_or("KasiVibe member")
        .to_string();
    let viewer_avatar_url = viewer
        .and_then(|profile| profile.avatar_url.as_deref())
        .unwrap_or("")
        .to_string();
    let viewer_handle = viewer
        .and_then(|profile| profile.handle.as_deref())
        .unwrap_or("")
        .to_string();
    let viewer_bio = viewer
        .and_then(|profile| profile.bio.as_deref())
        .unwrap_or("")
        .to_string();
    let viewer_kasi = viewer
        .and_then(|profile| profile.kasi.as_deref())
        .unwrap_or("")
        .to_string();
    let viewer_country = viewer
        .and_then(|profile| profile.country.as_deref())
        .unwrap_or("")
        .to_string();
    let viewer_followers_count = viewer.map_or(0, |profile| profile.followers_count);
    let viewer_following_count = viewer.map_or(0, |profile| profile.following_count);
    let viewer_posts_count = viewer.map_or(0, |profile| profile.posts_count);
    let trending_topics = trending_topics(&feed_posts);

    Ok(FeedData {
        session,
        viewer_id: auth_response.user.id,
        viewer_name,
        viewer_avatar_url,
        viewer_handle,
        viewer_bio,
        viewer_kasi,
        viewer_country,
        viewer_followers_count,
        viewer_following_count,
        viewer_posts_count,
        posts: feed_posts,
        profiles: community_profiles,
        suggested_profiles,
        trending_topics,
    })
}

fn validate_auth_credentials(email: &str, password: &str) -> Result<(), String> {
    if email.trim().is_empty() || password.trim().is_empty() {
        return Err("Please fill in both email and password.".into());
    }
    if password.chars().count() < 8 {
        return Err("Password must be at least 8 characters long.".into());
    }
    Ok(())
}

fn validate_signup_details(
    display_name: &str,
    kasi: &str,
    date_of_birth: &str,
    accepted_terms: bool,
) -> Result<(), String> {
    let today = utc_today()?;
    validate_signup_details_on(display_name, kasi, date_of_birth, accepted_terms, today)
}

fn validate_signup_details_on(
    display_name: &str,
    kasi: &str,
    date_of_birth: &str,
    accepted_terms: bool,
    today: (i32, u32, u32),
) -> Result<(), String> {
    if display_name.trim().is_empty() {
        return Err("Please provide your Display Name.".into());
    }
    if kasi.trim().is_empty() {
        return Err("Please enter your township or city.".into());
    }
    let date_of_birth = date_of_birth.trim();
    if date_of_birth.len() != 10
        || date_of_birth.as_bytes().get(4) != Some(&b'-')
        || date_of_birth.as_bytes().get(7) != Some(&b'-')
        || date_of_birth
            .bytes()
            .enumerate()
            .any(|(index, byte)| index != 4 && index != 7 && !byte.is_ascii_digit())
    {
        return Err("Enter your date of birth in YYYY-MM-DD format.".into());
    }
    let birth_date = parse_calendar_date(date_of_birth)
        .ok_or_else(|| "Enter a valid date of birth.".to_string())?;
    let minimum_year = today.0 - 18;
    let mut minimum_month = today.1;
    let mut minimum_day = today.2;
    if minimum_day > days_in_month(minimum_year, minimum_month) {
        minimum_month += 1;
        minimum_day = 1;
    }
    let minimum_birth_date = (minimum_year, minimum_month, minimum_day);
    if birth_date > minimum_birth_date {
        return Err("You must be at least 18 years old to create a KasiVibe account.".into());
    }
    if !accepted_terms {
        return Err("Please agree to the Terms and Conditions to create an account.".into());
    }
    Ok(())
}

fn parse_calendar_date(value: &str) -> Option<(i32, u32, u32)> {
    let mut parts = value.split('-');
    let year = parts.next()?.parse::<i32>().ok()?;
    let month = parts.next()?.parse::<u32>().ok()?;
    let day = parts.next()?.parse::<u32>().ok()?;
    if parts.next().is_some()
        || value.len() != 10
        || year < 100
        || !(1..=12).contains(&month)
        || !(1..=days_in_month(year, month)).contains(&day)
    {
        return None;
    }
    Some((year, month, day))
}

fn days_in_month(year: i32, month: u32) -> u32 {
    match month {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        2 if year % 400 == 0 || (year % 4 == 0 && year % 100 != 0) => 29,
        2 => 28,
        _ => 0,
    }
}

fn utc_today() -> Result<(i32, u32, u32), String> {
    let unix_days = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|error| format!("Could not determine the current date: {error}"))?
        .as_secs() as i64
        / 86_400;
    let shifted_days = unix_days + 719_468;
    let era = if shifted_days >= 0 {
        shifted_days
    } else {
        shifted_days - 146_096
    } / 146_097;
    let day_of_era = shifted_days - era * 146_097;
    let year_of_era =
        (day_of_era - day_of_era / 1_460 + day_of_era / 36_524 - day_of_era / 146_096) / 365;
    let mut year = year_of_era + era * 400;
    let day_of_year = day_of_era - (365 * year_of_era + year_of_era / 4 - year_of_era / 100);
    let month_part = (5 * day_of_year + 2) / 153;
    let day = day_of_year - (153 * month_part + 2) / 5 + 1;
    let month = month_part + if month_part < 10 { 3 } else { -9 };
    year += i64::from(month <= 2);
    Ok((year as i32, month as u32, day as u32))
}

fn sign_up_or_require_confirmation(
    email: &str,
    password: &str,
    display_name: &str,
    country: &str,
    kasi: &str,
    date_of_birth: &str,
    accepted_terms: bool,
) -> Result<AuthFlowResult, String> {
    validate_auth_credentials(email, password)?;
    validate_signup_details(display_name, kasi, date_of_birth, accepted_terms)?;

    let (supabase_url, publishable_key, client) = supabase_client()?;
    let http_response = client
        .post(format!("{supabase_url}/auth/v1/signup"))
        .header("apikey", &publishable_key)
        .json(&serde_json::json!({
            "email": email.trim(),
            "password": password,
            "data": {
                "handle": null,
                "display_name": display_name.trim(),
                "country": country.trim(),
                "kasi": kasi.trim(),
                "date_of_birth": date_of_birth.trim(),
            }
        }))
        .send()
        .map_err(|error| format!("Could not connect to Supabase Auth: {error}"))?;
    if !http_response.status().is_success() {
        let status = http_response.status();
        let body = http_response.text().unwrap_or_default();
        let detail = serde_json::from_str::<serde_json::Value>(&body)
            .ok()
            .and_then(|json| {
                json.get("error_description")
                    .or_else(|| json.get("msg"))
                    .or_else(|| json.get("message"))
                    .and_then(|value| value.as_str())
                    .map(str::to_owned)
            })
            .filter(|text| !text.trim().is_empty())
            .unwrap_or_else(|| format!("HTTP {status}"));
        return Err(format!("Sign-up failed: {detail}"));
    }
    let response = http_response
        .json::<SignupResponse>()
        .map_err(|error| format!("Could not read the sign-up response: {error}"))?;

    let user = response
        .user
        .or_else(|| response.id.map(|id| AuthenticatedUser { id }));
    let Some(user) = user else {
        return Err("Supabase did not return a user after registration.".into());
    };
    if response.access_token.trim().is_empty() {
        return Ok(AuthFlowResult::EmailConfirmationRequired(
            "If you already have an account with this email, switch to Sign In. Otherwise, check your inbox and spam folder for a confirmation email.".into(),
        ));
    }

    let auth_response = AuthResponse {
        access_token: response.access_token,
        refresh_token: response.refresh_token,
        expires_in: response.expires_in,
        user,
    };
    load_feed_for_session(supabase_url, publishable_key, client, auth_response)
        .map(AuthFlowResult::SignedIn)
}

fn verify_signup_confirmation(email: &str, token: &str) -> Result<FeedData, String> {
    if email.trim().is_empty() {
        return Err("Enter your email address first.".into());
    }
    if !(6..=8).contains(&token.len()) || !token.chars().all(|digit| digit.is_ascii_digit()) {
        return Err("Enter the verification code from your email.".into());
    }

    let (supabase_url, publishable_key, client) = supabase_client()?;
    let auth_response = client
        .post(format!("{supabase_url}/auth/v1/verify"))
        .header("apikey", &publishable_key)
        .json(&serde_json::json!({
            "type": "email",
            "email": email.trim(),
            "token": token.trim(),
        }))
        .send()
        .map_err(|error| format!("Could not connect to Supabase Auth: {error}"))?
        .error_for_status()
        .map_err(|error| format!("Could not verify the code: {error}"))?
        .json::<AuthResponse>()
        .map_err(|error| format!("Could not read the verification response: {error}"))?;

    load_feed_for_session(supabase_url, publishable_key, client, auth_response)
}

fn resend_signup_confirmation(email: &str) -> Result<(), String> {
    if email.trim().is_empty() {
        return Err("Enter your email address first.".into());
    }
    let (supabase_url, publishable_key, client) = supabase_client()?;
    client
        .post(format!("{supabase_url}/auth/v1/resend"))
        .header("apikey", &publishable_key)
        .json(&serde_json::json!({
            "type": "signup",
            "email": email.trim(),
        }))
        .send()
        .map_err(|error| format!("Could not connect to Supabase Auth: {error}"))?
        .error_for_status()
        .map_err(|error| format!("Could not resend the confirmation code: {error}"))?;
    Ok(())
}

fn trusted_media_url(raw_url: &str) -> Result<Url, String> {
    let media_url = Url::parse(raw_url).map_err(|error| format!("Invalid media URL: {error}"))?;
    if !matches!(media_url.scheme(), "https" | "http")
        || !media_url.username().is_empty()
        || media_url.password().is_some()
    {
        return Err("Media must use a supported HTTP(S) URL.".into());
    }

    let allowed_origins = [
        std::env::var("EXPO_PUBLIC_SUPABASE_URL")
            .ok()
            .or_else(|| bundled_public_setting("EXPO_PUBLIC_SUPABASE_URL").map(str::to_owned)),
        std::env::var("EXPO_PUBLIC_R2_PUBLIC_BASE_URL")
            .ok()
            .or_else(|| {
                bundled_public_setting("EXPO_PUBLIC_R2_PUBLIC_BASE_URL").map(str::to_owned)
            }),
        std::env::var("R2_PUBLIC_BASE_URL").ok(),
    ];
    let is_trusted = allowed_origins.into_iter().flatten().any(|origin| {
        let Ok(origin) = Url::parse(origin.trim_end_matches('/')) else {
            return false;
        };
        same_origin(&media_url, &origin)
    });
    if !is_trusted {
        return Err("This media host is not configured for KasiVibe.".into());
    }
    Ok(media_url)
}

fn same_origin(left: &Url, right: &Url) -> bool {
    left.scheme() == right.scheme()
        && left.host_str() == right.host_str()
        && left.port_or_known_default() == right.port_or_known_default()
}

fn media_extension(media_type: &str, content_type: &str, media_url: &Url) -> Option<&'static str> {
    let content_type = content_type
        .split(';')
        .next()
        .unwrap_or_default()
        .trim()
        .to_ascii_lowercase();
    let extension = match (media_type, content_type.as_str()) {
        ("video", "video/mp4") => "mp4",
        ("video", "video/quicktime") => "mov",
        ("video", "video/webm") => "webm",
        ("video", "video/x-m4v") => "m4v",
        ("image", "image/jpeg" | "image/jpg") => "jpg",
        ("image", "image/png") => "png",
        ("image", "image/webp") => "webp",
        _ => {
            let candidate = Path::new(media_url.path())
                .extension()
                .and_then(|extension| extension.to_str())
                .unwrap_or_default()
                .to_ascii_lowercase();
            match (media_type, candidate.as_str()) {
                ("video", "mp4") => "mp4",
                ("video", "mov") => "mov",
                ("video", "webm") => "webm",
                ("video", "m4v") => "m4v",
                ("image", "jpg" | "jpeg") => "jpg",
                ("image", "png") => "png",
                ("image", "webp") => "webp",
                _ => return None,
            }
        }
    };
    Some(match extension {
        "jpeg" => "jpg",
        extension => extension,
    })
}

fn download_inline_image(raw_url: &str) -> Result<(Vec<u8>, String), String> {
    download_trusted_image(raw_url, MAX_INLINE_IMAGE_BYTES, "image preview")
}

fn download_inline_avatar(raw_url: &str) -> Result<(Vec<u8>, String), String> {
    download_trusted_image(raw_url, MAX_INLINE_AVATAR_BYTES, "profile picture")
}

fn download_trusted_image(
    raw_url: &str,
    max_bytes: u64,
    label: &str,
) -> Result<(Vec<u8>, String), String> {
    let media_url = trusted_media_url(raw_url)?;
    let client = shared_media_client()?;
    let response = client
        .get(media_url.clone())
        .send()
        .map_err(|error| format!("Could not load the {label}: {error}"))?;
    if !response.status().is_success() {
        return Err(format!(
            "Could not load the {label}: server returned HTTP {}.",
            response.status()
        ));
    }
    if response
        .content_length()
        .is_some_and(|length| length > max_bytes)
    {
        return Err(format!(
            "The {label} exceeds the {} MB limit.",
            max_bytes / 1024 / 1024
        ));
    }
    let content_type = response
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .unwrap_or("application/octet-stream")
        .to_owned();
    let extension = media_extension("image", &content_type, &media_url)
        .ok_or_else(|| format!("Unsupported image format: {content_type}"))?;
    let mut bytes = Vec::new();
    response
        .take(max_bytes + 1)
        .read_to_end(&mut bytes)
        .map_err(|error| format!("Could not read the {label}: {error}"))?;
    if bytes.len() as u64 > max_bytes {
        return Err(format!(
            "The {label} exceeds the {} MB limit.",
            max_bytes / 1024 / 1024
        ));
    }
    Ok((bytes, extension.to_string()))
}

fn media_cache_directory() -> Result<PathBuf, String> {
    #[cfg(target_os = "windows")]
    let root = std::env::var_os("LOCALAPPDATA")
        .map(PathBuf::from)
        .ok_or_else(|| {
            "The Windows local application data directory is unavailable.".to_string()
        })?;

    #[cfg(target_os = "macos")]
    let root = std::env::var_os("HOME")
        .map(PathBuf::from)
        .ok_or_else(|| "The user home directory is unavailable.".to_string())?
        .join("Library/Caches");

    #[cfg(target_os = "linux")]
    let root = std::env::var_os("XDG_CACHE_HOME")
        .map(PathBuf::from)
        .filter(|path| path.is_absolute())
        .or_else(|| std::env::var_os("HOME").map(|home| PathBuf::from(home).join(".cache")))
        .ok_or_else(|| "The user cache directory is unavailable.".to_string())?;

    #[cfg(not(any(target_os = "windows", target_os = "macos", target_os = "linux")))]
    let root = std::env::temp_dir();

    let directory = root.join("KasiVibe").join("media");
    fs::create_dir_all(&directory)
        .map_err(|error| format!("Could not create the media cache: {error}"))?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(&directory, fs::Permissions::from_mode(0o700))
            .map_err(|error| format!("Could not secure the media cache: {error}"))?;
    }
    Ok(directory)
}

fn download_media_to_cache(raw_url: &str, media_type: &str) -> Result<PathBuf, String> {
    if !matches!(media_type, "video" | "image") {
        return Err("This media type cannot be opened externally.".into());
    }
    let media_url = trusted_media_url(raw_url)?;
    let client = shared_media_client()?;
    let response = client
        .get(media_url.clone())
        .send()
        .map_err(|error| format!("Could not download media: {error}"))?;
    if !response.status().is_success() {
        return Err(format!(
            "Could not download media: server returned HTTP {}.",
            response.status()
        ));
    }
    if response
        .content_length()
        .is_some_and(|length| length > MAX_MEDIA_BYTES)
    {
        return Err("Media exceeds the 50 MB download limit.".into());
    }
    let content_type = response
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .unwrap_or("application/octet-stream")
        .to_owned();
    let extension = media_extension(media_type, &content_type, &media_url)
        .ok_or_else(|| format!("Unsupported media format: {content_type}"))?;

    let directory = media_cache_directory()?;
    let timestamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|error| format!("Could not name the cached media file: {error}"))?
        .as_nanos();
    let path = directory.join(format!(
        "kasivibe-media-{}-{timestamp}.{extension}",
        std::process::id()
    ));
    let mut options = OpenOptions::new();
    options.write(true).create_new(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(0o600);
    }
    let mut file = options
        .open(&path)
        .map_err(|error| format!("Could not save the downloaded media: {error}"))?;

    let copied = match std::io::copy(&mut response.take(MAX_MEDIA_BYTES + 1), &mut file) {
        Ok(copied) => copied,
        Err(error) => {
            drop(file);
            let _ = fs::remove_file(&path);
            return Err(format!("Could not save the downloaded media: {error}"));
        }
    };
    if copied > MAX_MEDIA_BYTES {
        drop(file);
        let _ = fs::remove_file(&path);
        return Err("Media exceeds the 50 MB download limit.".into());
    }
    Ok(path)
}

fn download_and_open_media(raw_url: &str, media_type: &str) -> Result<(), String> {
    let path = download_media_to_cache(raw_url, media_type)?;
    if let Err(error) = open::that(&path) {
        let _ = fs::remove_file(&path);
        return Err(format!(
            "Could not open media in the default application: {error}"
        ));
    }
    Ok(())
}

#[cfg(not(target_os = "android"))]
#[derive(Clone)]
struct PlatformAppHandle;

#[cfg(target_os = "android")]
type PlatformAppHandle = slint::android::AndroidApp;

#[cfg(not(target_os = "android"))]
fn open_external_url(_app: &PlatformAppHandle, url: &str) -> Result<(), String> {
    open::that(url).map_err(|error| format!("Could not open link: {error}"))
}

#[cfg(target_os = "android")]
fn open_external_url(app: &PlatformAppHandle, url: &str) -> Result<(), String> {
    android_intents::launch_view(app, url, None)
}

#[cfg(not(target_os = "android"))]
fn open_external_media(
    _app: &PlatformAppHandle,
    url: &str,
    media_type: &str,
) -> Result<(), String> {
    download_and_open_media(url, media_type)
}

#[cfg(target_os = "android")]
fn open_external_media(
    app: &PlatformAppHandle,
    raw_url: &str,
    media_type: &str,
) -> Result<(), String> {
    if !matches!(media_type, "video" | "image") {
        return Err("This media type cannot be opened externally.".into());
    }
    let media_url = trusted_media_url(raw_url)?;
    let mime_type = match media_type {
        "video" => "video/*",
        "image" => "image/*",
        _ => unreachable!(),
    };
    android_intents::launch_view(app, media_url.as_str(), Some(mime_type))
}

#[cfg(target_os = "android")]
mod android_intents {
    use jni::{JavaVM, objects::JString, refs::Global};
    use std::{sync::mpsc, time::Duration};

    jni::bind_java_type! {
        Uri => android.net.Uri,
        methods {
            static fn parse(value: JString) -> Uri,
        },
    }

    jni::bind_java_type! {
        Intent => android.content.Intent,
        type_map = {
            Uri => android.net.Uri,
        },
        constructors {
            fn new(action: JString),
        },
        methods {
            fn set_data(uri: Uri) -> Intent,
            fn set_data_and_type(uri: Uri, mime_type: JString) -> Intent,
        },
    }

    jni::bind_java_type! {
        Activity => android.app.Activity,
        type_map = {
            Intent => android.content.Intent,
        },
        methods {
            fn start_activity(intent: Intent),
        },
    }

    pub(super) fn launch_view(
        app: &slint::android::AndroidApp,
        url: &str,
        mime_type: Option<&str>,
    ) -> Result<(), String> {
        let app = app.clone();
        let callback_app = app.clone();
        let url = url.to_owned();
        let mime_type = mime_type.map(str::to_owned);
        let (sender, receiver) = mpsc::channel();
        app.run_on_java_main_thread(Box::new(move || {
            let vm = unsafe { JavaVM::from_raw(callback_app.vm_as_ptr() as _) };
            let result = vm
                .attach_current_thread(|env| -> jni::errors::Result<()> {
                    let activity_ptr = callback_app.activity_as_ptr() as jni::sys::jobject;
                    let activity = unsafe { env.as_cast_raw::<Global<Activity>>(&activity_ptr)? };
                    let action = JString::from_str(env, "android.intent.action.VIEW")?;
                    let intent = Intent::new(env, &action)?;
                    let url = JString::from_str(env, &url)?;
                    let uri = Uri::parse(env, &url)?;

                    if let Some(mime_type) = mime_type.as_deref() {
                        let mime_type = JString::from_str(env, mime_type)?;
                        intent.set_data_and_type(env, &uri, &mime_type)?;
                    } else {
                        intent.set_data(env, &uri)?;
                    }
                    activity.start_activity(env, &intent)?;
                    Ok(())
                })
                .map_err(|error| error.to_string());
            let _ = sender.send(result);
        }));

        receiver
            .recv_timeout(Duration::from_secs(15))
            .map_err(|error| format!("Could not launch the Android app: {error}"))?
    }
}

fn trending_topics(posts: &[FeedPostData]) -> Vec<TrendingTopic> {
    let mut counts = std::collections::HashMap::<String, usize>::new();
    for post in posts {
        for hashtag in &post.hashtags {
            let tag = hashtag
                .trim()
                .trim_start_matches('#')
                .trim_matches(|character: char| {
                    !character.is_ascii_alphanumeric() && character != '_'
                });
            if !tag.is_empty() {
                *counts.entry(tag.to_lowercase()).or_default() += 1;
            }
        }
    }

    let mut topics = counts.into_iter().collect::<Vec<_>>();
    topics.sort_by(|left, right| right.1.cmp(&left.1).then_with(|| left.0.cmp(&right.0)));
    topics
        .into_iter()
        .take(3)
        .map(|(tag, count)| TrendingTopic {
            tag: tag.into(),
            count: format!("{count} {}", if count == 1 { "post" } else { "posts" }).into(),
        })
        .collect()
}

fn tags_from_content(content: &str) -> Vec<String> {
    let mut tags = std::collections::BTreeSet::new();
    for word in content.split_whitespace() {
        let Some(tag) = word.strip_prefix('#') else {
            continue;
        };
        let tag = tag
            .trim_matches(|character: char| !character.is_ascii_alphanumeric() && character != '_');
        if !tag.is_empty() {
            tags.insert(format!("#{}", tag.to_lowercase()));
        }
    }
    tags.into_iter().collect()
}

fn validate_text_post(content: &str) -> Result<String, String> {
    let content = content.trim();
    if content.is_empty() {
        return Err("Write something before publishing your post.".into());
    }
    if content.chars().count() > 3000 {
        return Err("Posts must be 3000 characters or fewer.".into());
    }
    Ok(content.to_string())
}

fn create_text_post(
    session: &AuthSession,
    content: &str,
    author: &str,
    handle: &str,
    author_avatar_url: &str,
    kasi: &str,
    country: &str,
) -> Result<FeedPostData, String> {
    let content = validate_text_post(content)?;

    let client = Client::builder()
        .timeout(Duration::from_secs(20))
        .build()
        .map_err(|error| format!("Could not initialize Supabase client: {error}"))?;
    let hashtags = tags_from_content(&content);
    let response = client
        .post(format!("{}/rest/v1/posts", session.supabase_url))
        .header("apikey", &session.publishable_key)
        .header("Authorization", format!("Bearer {}", session.access_token))
        .header("Prefer", "return=representation")
        .json(&serde_json::json!({
            "author_id": session.user_id,
            "content": content,
            "hashtags": hashtags,
            "media_type": "none",
        }))
        .send()
        .map_err(|error| format!("Could not connect to KasiVibe: {error}"))?
        .error_for_status()
        .map_err(|error| format!("Could not publish the post: {error}"))?;
    let mut posts = response
        .json::<Vec<Post>>()
        .map_err(|error| format!("Could not read the published post: {error}"))?;
    let post = posts
        .pop()
        .ok_or_else(|| "KasiVibe did not return the published post.".to_string())?;
    let hashtags_text = post.hashtags.join(" ");
    Ok(FeedPostData {
        id: post.id,
        author_id: session.user_id.clone(),
        author: author.to_string(),
        handle: handle.to_string(),
        author_location: [kasi, country]
            .into_iter()
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .collect::<Vec<_>>()
            .join(", "),
        content: post.content.clone(),
        hashtags: post.hashtags.clone(),
        engagement_score: 0,
        search_text: format!("{content} {hashtags_text} {author} {handle}").to_lowercase(),
        media_label: String::new(),
        media_url: String::new(),
        media_type: String::new(),
        author_avatar_url: author_avatar_url.to_string(),
        sharp_count: post.sharp_count,
        boza_count: post.boza_count,
        heart_count: post.heart_count,
        comments_count: post.comments_count,
        views_count: post.views_count,
        has_boza: false,
        has_heart: false,
    })
}

fn toggle_post_reaction(
    session: &AuthSession,
    post_id: &str,
    reaction_type: &str,
    enabled: bool,
) -> Result<(), String> {
    if !matches!(reaction_type, "boza" | "heart") {
        return Err("Choose a supported post reaction.".into());
    }
    let client = Client::builder()
        .timeout(Duration::from_secs(20))
        .build()
        .map_err(|error| format!("Could not initialize Supabase client: {error}"))?;
    let endpoint = format!("{}/rest/v1/post_reactions", session.supabase_url);
    let request = if enabled {
        client
            .post(&endpoint)
            .query(&[("on_conflict", "post_id,user_id,reaction_type")])
            .header("Prefer", "resolution=ignore-duplicates,return=minimal")
            .json(&serde_json::json!({
                "post_id": post_id,
                "user_id": session.user_id,
                "reaction_type": reaction_type,
            }))
    } else {
        client
            .delete(&endpoint)
            .query(&[
                ("post_id", &format!("eq.{post_id}")),
                ("user_id", &format!("eq.{}", session.user_id)),
                ("reaction_type", &format!("eq.{reaction_type}")),
            ])
    };
    request
        .header("apikey", &session.publishable_key)
        .header("Authorization", format!("Bearer {}", session.access_token))
        .send()
        .map_err(|error| format!("Could not update your reaction: {error}"))?
        .error_for_status()
        .map_err(|error| format!("Could not update your reaction: {error}"))?;
    Ok(())
}

fn load_post_comments(
    session: &AuthSession,
    post_id: &str,
) -> Result<Vec<PostCommentData>, String> {
    let client = Client::builder()
        .timeout(Duration::from_secs(20))
        .build()
        .map_err(|error| format!("Could not initialize Supabase client: {error}"))?;
    let comments = client
        .get(format!("{}/rest/v1/post_comments", session.supabase_url))
        .header("apikey", &session.publishable_key)
        .header("Authorization", format!("Bearer {}", session.access_token))
        .query(&[
            ("select", "id,post_id,author_id,content,created_at"),
            ("post_id", &format!("eq.{post_id}")),
            ("order", "created_at.asc"),
            ("limit", "200"),
        ])
        .send()
        .map_err(|error| format!("Could not load comments: {error}"))?
        .error_for_status()
        .map_err(|error| format!("Could not load comments: {error}"))?
        .json::<Vec<PostCommentRow>>()
        .map_err(|error| format!("Could not read comments: {error}"))?;
    let author_ids = comments
        .iter()
        .map(|comment| comment.author_id.clone())
        .collect::<std::collections::HashSet<_>>()
        .into_iter()
        .collect::<Vec<_>>();
    let profiles = parse_profile_rows(session, &author_ids)?;
    Ok(comments
        .into_iter()
        .filter_map(|comment| {
            let profile = profiles.get(&comment.author_id)?;
            Some(PostCommentData {
                id: comment.id,
                author: profile
                    .display_name
                    .as_deref()
                    .unwrap_or("KasiVibe member")
                    .to_string(),
                handle: profile.handle.as_deref().unwrap_or("").to_string(),
                avatar_url: profile.avatar_url.as_deref().unwrap_or("").to_string(),
                content: comment.content,
                time: format_message_time(&comment.created_at),
            })
        })
        .collect())
}

fn create_post_comment(session: &AuthSession, post_id: &str, content: &str) -> Result<(), String> {
    let content = content.trim();
    if content.is_empty() || content.chars().count() > 2000 {
        return Err("Comments must be between 1 and 2000 characters.".into());
    }
    let client = Client::builder()
        .timeout(Duration::from_secs(20))
        .build()
        .map_err(|error| format!("Could not initialize Supabase client: {error}"))?;
    client
        .post(format!("{}/rest/v1/post_comments", session.supabase_url))
        .header("apikey", &session.publishable_key)
        .header("Authorization", format!("Bearer {}", session.access_token))
        .header("Prefer", "return=minimal")
        .json(&serde_json::json!({
            "post_id": post_id,
            "author_id": session.user_id,
            "content": content,
        }))
        .send()
        .map_err(|error| format!("Could not post your comment: {error}"))?
        .error_for_status()
        .map_err(|error| format!("Could not post your comment: {error}"))?;
    Ok(())
}

fn parse_profile_rows(
    session: &AuthSession,
    ids: &[String],
) -> Result<std::collections::HashMap<String, Profile>, String> {
    if ids.is_empty() {
        return Ok(std::collections::HashMap::new());
    }
    let client = Client::builder()
        .timeout(Duration::from_secs(20))
        .build()
        .map_err(|error| format!("Could not initialize Supabase client: {error}"))?;
    let id_filter = format!("in.({})", ids.join(","));
    let profiles = client
        .get(format!("{}/rest/v1/profiles", session.supabase_url))
        .header("apikey", &session.publishable_key)
        .header("Authorization", format!("Bearer {}", session.access_token))
        .query(&[
            (
                "select",
                "id,display_name,handle,bio,kasi,country,avatar_url,followers_count,following_count,posts_count",
            ),
            ("id", &id_filter),
        ])
        .send()
        .map_err(|error| format!("Could not load message profiles: {error}"))?
        .error_for_status()
        .map_err(|error| format!("Could not load message profiles: {error}"))?
        .json::<Vec<Profile>>()
        .map_err(|error| format!("Could not read message profiles: {error}"))?;
    Ok(profiles
        .into_iter()
        .map(|profile| (profile.id.clone(), profile))
        .collect())
}

fn load_message_inbox(session: &AuthSession) -> Result<MessageInboxData, String> {
    let client = Client::builder()
        .timeout(Duration::from_secs(20))
        .build()
        .map_err(|error| format!("Could not initialize Supabase client: {error}"))?;
    let user_id = &session.user_id;
    let or_filter = format!("(sender_id.eq.{user_id},recipient_id.eq.{user_id})");
    let messages = client
        .get(format!("{}/rest/v1/direct_messages", session.supabase_url))
        .header("apikey", &session.publishable_key)
        .header("Authorization", format!("Bearer {}", session.access_token))
        .query(&[
            (
                "select",
                "id,sender_id,recipient_id,content,read_at,created_at",
            ),
            ("or", &or_filter),
            ("order", "created_at.desc"),
            ("limit", "500"),
        ])
        .send()
        .map_err(|error| format!("Could not load messages: {error}"))?
        .error_for_status()
        .map_err(|error| format!("Could not load messages: {error}"))?
        .json::<Vec<DirectMessageRow>>()
        .map_err(|error| format!("Could not read messages: {error}"))?;

    let peer_ids = messages
        .iter()
        .map(|message| {
            if message.sender_id == *user_id {
                message.recipient_id.clone()
            } else {
                message.sender_id.clone()
            }
        })
        .collect::<std::collections::HashSet<_>>()
        .into_iter()
        .collect::<Vec<_>>();
    let profiles = parse_profile_rows(session, &peer_ids)?;
    let mut conversations = std::collections::HashMap::<String, MessageConversationData>::new();
    let mut unread_count = 0;
    for message in messages {
        let peer_id = if message.sender_id == *user_id {
            message.recipient_id.clone()
        } else {
            message.sender_id.clone()
        };
        let Some(profile) = profiles.get(&peer_id) else {
            continue;
        };
        let conversation =
            conversations
                .entry(peer_id.clone())
                .or_insert_with(|| MessageConversationData {
                    peer_id,
                    peer_name: profile
                        .display_name
                        .as_deref()
                        .unwrap_or("KasiVibe member")
                        .to_string(),
                    peer_handle: profile.handle.as_deref().unwrap_or("").to_string(),
                    peer_avatar_url: profile.avatar_url.as_deref().unwrap_or("").to_string(),
                    content: message.content.clone(),
                    time: format_message_time(&message.created_at),
                    unread_count: 0,
                });
        if message.recipient_id == *user_id && message.read_at.is_none() {
            conversation.unread_count += 1;
            unread_count += 1;
        }
    }
    let mut conversations = conversations.into_values().collect::<Vec<_>>();
    conversations.sort_by(|left, right| right.time.cmp(&left.time));
    Ok(MessageInboxData {
        conversations,
        unread_count,
    })
}

fn load_message_conversation(
    session: &AuthSession,
    peer_id: &str,
) -> Result<(CommunityProfileData, Vec<ConversationMessageData>), String> {
    if peer_id == session.user_id {
        return Err("You cannot open a conversation with yourself.".into());
    }
    let client = Client::builder()
        .timeout(Duration::from_secs(20))
        .build()
        .map_err(|error| format!("Could not initialize Supabase client: {error}"))?;
    let peer_profiles = client
        .get(format!("{}/rest/v1/profiles", session.supabase_url))
        .header("apikey", &session.publishable_key)
        .header("Authorization", format!("Bearer {}", session.access_token))
        .query(&[
            (
                "select",
                "id,display_name,handle,bio,kasi,country,avatar_url,followers_count,following_count,posts_count",
            ),
            ("id", &format!("eq.{peer_id}")),
            ("limit", "1"),
        ])
        .send()
        .map_err(|error| format!("Could not load this profile: {error}"))?
        .error_for_status()
        .map_err(|error| format!("Could not load this profile: {error}"))?
        .json::<Vec<Profile>>()
        .map_err(|error| format!("Could not read this profile: {error}"))?;
    let peer = peer_profiles
        .into_iter()
        .next()
        .ok_or_else(|| "This KasiVibe profile could not be found.".to_string())?;
    let peer_data = CommunityProfileData {
        id: peer.id.clone(),
        name: peer
            .display_name
            .as_deref()
            .unwrap_or("KasiVibe member")
            .to_string(),
        handle: peer.handle.as_deref().unwrap_or("").to_string(),
        bio: peer.bio.as_deref().unwrap_or("").to_string(),
        kasi: peer.kasi.as_deref().unwrap_or("").to_string(),
        country: peer.country.as_deref().unwrap_or("").to_string(),
        avatar_url: peer.avatar_url.as_deref().unwrap_or("").to_string(),
        followers_count: peer.followers_count,
        following_count: peer.following_count,
        posts_count: peer.posts_count,
    };

    let user_id = &session.user_id;
    let or_filter = format!(
        "(and(sender_id.eq.{user_id},recipient_id.eq.{peer_id}),and(sender_id.eq.{peer_id},recipient_id.eq.{user_id}))"
    );
    let messages = client
        .get(format!("{}/rest/v1/direct_messages", session.supabase_url))
        .header("apikey", &session.publishable_key)
        .header("Authorization", format!("Bearer {}", session.access_token))
        .query(&[
            (
                "select",
                "id,sender_id,recipient_id,content,read_at,created_at",
            ),
            ("or", &or_filter),
            ("order", "created_at.asc"),
            ("limit", "500"),
        ])
        .send()
        .map_err(|error| format!("Could not load this conversation: {error}"))?
        .error_for_status()
        .map_err(|error| format!("Could not load this conversation: {error}"))?
        .json::<Vec<DirectMessageRow>>()
        .map_err(|error| format!("Could not read this conversation: {error}"))?;

    if messages
        .iter()
        .any(|message| message.recipient_id == *user_id && message.read_at.is_none())
    {
        let sender_filter = format!("eq.{peer_id}");
        let recipient_filter = format!("eq.{user_id}");
        client
            .patch(format!("{}/rest/v1/direct_messages", session.supabase_url))
            .header("apikey", &session.publishable_key)
            .header("Authorization", format!("Bearer {}", session.access_token))
            .query(&[
                ("sender_id", sender_filter.as_str()),
                ("recipient_id", recipient_filter.as_str()),
                ("read_at", "is.null"),
            ])
            .json(&serde_json::json!({ "read_at": current_timestamp()? }))
            .send()
            .map_err(|error| format!("Could not mark messages as read: {error}"))?
            .error_for_status()
            .map_err(|error| format!("Could not mark messages as read: {error}"))?;
    }

    let profile_ids = vec![session.user_id.clone(), peer_id.to_string()];
    let profiles = parse_profile_rows(session, &profile_ids)?;
    let messages = messages
        .into_iter()
        .filter_map(|message| {
            let sender = profiles.get(&message.sender_id)?;
            Some(ConversationMessageData {
                id: message.id,
                sender_id: message.sender_id,
                sender_name: sender
                    .display_name
                    .as_deref()
                    .unwrap_or("KasiVibe member")
                    .to_string(),
                sender_avatar_url: sender.avatar_url.as_deref().unwrap_or("").to_string(),
                content: message.content,
                time: format_message_time(&message.created_at),
            })
        })
        .collect();
    Ok((peer_data, messages))
}

fn send_direct_message(
    session: &AuthSession,
    peer_id: &str,
    content: &str,
) -> Result<ConversationMessageData, String> {
    let content = content.trim();
    if content.is_empty() || content.chars().count() > 2000 {
        return Err("Messages must be between 1 and 2000 characters.".into());
    }
    if peer_id == session.user_id {
        return Err("You cannot message your own profile.".into());
    }
    let client = Client::builder()
        .timeout(Duration::from_secs(20))
        .build()
        .map_err(|error| format!("Could not initialize Supabase client: {error}"))?;
    let response = client
        .post(format!("{}/rest/v1/direct_messages", session.supabase_url))
        .header("apikey", &session.publishable_key)
        .header("Authorization", format!("Bearer {}", session.access_token))
        .header("Prefer", "return=representation")
        .json(&serde_json::json!({
            "sender_id": session.user_id,
            "recipient_id": peer_id,
            "content": content,
        }))
        .send()
        .map_err(|error| format!("Could not send this message: {error}"))?
        .error_for_status()
        .map_err(|error| format!("Could not send this message: {error}"))?
        .json::<Vec<DirectMessageRow>>()
        .map_err(|error| format!("Could not read the sent message: {error}"))?;
    let message = response
        .into_iter()
        .next()
        .ok_or_else(|| "KasiVibe did not return the sent message.".to_string())?;
    let own_profile = parse_profile_rows(session, std::slice::from_ref(&session.user_id))?;
    let sender = own_profile
        .get(&session.user_id)
        .ok_or_else(|| "Could not load your profile to display the message.".to_string())?;
    Ok(ConversationMessageData {
        id: message.id,
        sender_id: message.sender_id,
        sender_name: sender
            .display_name
            .as_deref()
            .unwrap_or("KasiVibe member")
            .to_string(),
        sender_avatar_url: sender.avatar_url.as_deref().unwrap_or("").to_string(),
        content: message.content,
        time: format_message_time(&message.created_at),
    })
}

fn find_profile_by_handle(
    session: &AuthSession,
    raw_handle: &str,
) -> Result<CommunityProfileData, String> {
    let handle = raw_handle.trim().trim_start_matches('@').to_lowercase();
    if !(3..=30).contains(&handle.len())
        || !handle
            .bytes()
            .all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit() || byte == b'_')
    {
        return Err("Enter a valid KasiVibe handle.".into());
    }
    let client = Client::builder()
        .timeout(Duration::from_secs(20))
        .build()
        .map_err(|error| format!("Could not initialize Supabase client: {error}"))?;
    let profile = client
        .get(format!("{}/rest/v1/profiles", session.supabase_url))
        .header("apikey", &session.publishable_key)
        .header("Authorization", format!("Bearer {}", session.access_token))
        .query(&[
            (
                "select",
                "id,display_name,handle,bio,kasi,country,avatar_url,followers_count,following_count,posts_count",
            ),
            ("handle", &format!("eq.{handle}")),
            ("limit", "1"),
        ])
        .send()
        .map_err(|error| format!("Could not find the recipient: {error}"))?
        .error_for_status()
        .map_err(|error| format!("Could not find the recipient: {error}"))?
        .json::<Vec<Profile>>()
        .map_err(|error| format!("Could not read the recipient profile: {error}"))?
        .into_iter()
        .next()
        .ok_or_else(|| format!("No KasiVibe profile was found for @{handle}."))?;
    Ok(CommunityProfileData {
        id: profile.id,
        name: profile
            .display_name
            .as_deref()
            .unwrap_or("KasiVibe member")
            .to_string(),
        handle: profile.handle.as_deref().unwrap_or("").to_string(),
        bio: profile.bio.as_deref().unwrap_or("").to_string(),
        kasi: profile.kasi.as_deref().unwrap_or("").to_string(),
        country: profile.country.as_deref().unwrap_or("").to_string(),
        avatar_url: profile.avatar_url.as_deref().unwrap_or("").to_string(),
        followers_count: profile.followers_count,
        following_count: profile.following_count,
        posts_count: profile.posts_count,
    })
}

fn current_timestamp() -> Result<String, String> {
    let seconds = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|error| format!("Could not determine the current time: {error}"))?
        .as_secs();
    let (year, month, day) = utc_today()?;
    let seconds_in_day = seconds % 86_400;
    let hour = seconds_in_day / 3_600;
    let minute = (seconds_in_day % 3_600) / 60;
    let second = seconds_in_day % 60;
    Ok(format!(
        "{year:04}-{month:02}-{day:02}T{hour:02}:{minute:02}:{second:02}Z"
    ))
}

fn format_message_time(timestamp: &str) -> String {
    timestamp.get(..16).unwrap_or(timestamp).replace('T', " ")
}

fn check_for_update() -> UpdateCheck {
    let client = match Client::builder()
        .timeout(Duration::from_secs(8))
        .user_agent(concat!("KasiVibe-Slint/", env!("CARGO_PKG_VERSION")))
        .build()
    {
        Ok(client) => client,
        Err(error) => return UpdateCheck::Failed(format!("Could not start update check: {error}")),
    };

    check_for_update_from(
        &client,
        &format!("https://api.github.com/repos/{RELEASE_REPOSITORY}/releases/latest"),
        env!("CARGO_PKG_VERSION"),
    )
}

fn check_for_update_from(client: &Client, release_url: &str, current_version: &str) -> UpdateCheck {
    let response = match client.get(release_url).send() {
        Ok(response) => response,
        Err(error) => {
            return UpdateCheck::Failed(format!("Could not check GitHub Releases: {error}"));
        }
    };

    if response.status() == reqwest::StatusCode::NOT_FOUND {
        return UpdateCheck::Failed(
            "No published GitHub Release was found. Publish a release to enable update checks."
                .into(),
        );
    }
    if !response.status().is_success() {
        return UpdateCheck::Failed(format!(
            "GitHub Releases returned HTTP {}.",
            response.status()
        ));
    }

    let release = match response.json::<GitHubRelease>() {
        Ok(release) => release,
        Err(error) => {
            return UpdateCheck::Failed(format!("Could not read the latest release: {error}"));
        }
    };
    if release.draft || release.prerelease {
        return UpdateCheck::Failed("The latest release is a draft or prerelease.".into());
    }

    let latest = release.tag_name.trim_start_matches('v');
    let current = current_version;
    match (
        semver::Version::parse(current),
        semver::Version::parse(latest),
    ) {
        (Ok(current), Ok(latest)) if latest > current => UpdateCheck::Available {
            version: release.tag_name,
            url: release.html_url,
        },
        (Ok(_), Ok(_)) => UpdateCheck::Current,
        _ => UpdateCheck::Failed(format!(
            "Could not compare release version '{}' with app version '{current}'.",
            release.tag_name
        )),
    }
}

#[cfg(test)]
mod update_tests {
    use super::*;
    use std::io::{Read, Write};
    use std::net::TcpListener;

    fn test_feed_post(
        id: &str,
        content: &str,
        media_type: &str,
        engagement_score: i32,
    ) -> FeedPost {
        FeedPost {
            id: id.into(),
            author_id: "author-id".into(),
            author: "Member".into(),
            handle: "member".into(),
            author_location: "".into(),
            content: content.into(),
            hashtags: ModelRc::new(VecModel::from(
                tags_from_content(content)
                    .into_iter()
                    .map(slint::SharedString::from)
                    .collect::<Vec<_>>(),
            )),
            search_text: format!("{content} member").into(),
            engagement_score,
            media_label: "".into(),
            media_url: "".into(),
            media_type: media_type.into(),
            author_avatar_url: "".into(),
            author_avatar_image: slint::Image::default(),
            has_author_avatar: false,
            media_image: slint::Image::default(),
            has_preview: false,
            sharp_count: 0,
            boza_count: 0,
            heart_count: 0,
            comments_count: 0,
            views_count: 0,
            has_boza: false,
            has_heart: false,
            is_playing: false,
        }
    }

    fn check_with_response(status: &str, body: &str, current_version: &str) -> UpdateCheck {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let address = listener.local_addr().unwrap();
        let status = status.to_owned();
        let body = body.to_owned();
        let server = std::thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            let mut request = [0; 1024];
            stream.read(&mut request).unwrap();
            write!(
                stream,
                "HTTP/1.1 {status}\r\ncontent-type: application/json\r\ncontent-length: {}\r\nconnection: close\r\n\r\n{body}",
                body.len()
            )
            .unwrap();
        });

        let client = Client::builder()
            .timeout(Duration::from_secs(2))
            .build()
            .unwrap();
        let result = check_for_update_from(
            &client,
            &format!("http://{address}/latest"),
            current_version,
        );
        server.join().unwrap();
        result
    }

    #[test]
    fn newer_release_is_available() {
        let result = check_with_response(
            "200 OK",
            r#"{"tag_name":"v1.2.0","html_url":"https://github.com/example/release","draft":false,"prerelease":false}"#,
            "1.1.0",
        );

        assert_eq!(
            result,
            UpdateCheck::Available {
                version: "v1.2.0".into(),
                url: "https://github.com/example/release".into()
            }
        );
    }

    #[test]
    fn current_or_older_release_is_not_an_update() {
        for tag in ["v1.1.0", "v1.0.0"] {
            let body = format!(
                r#"{{"tag_name":"{tag}","html_url":"https://github.com/example/release","draft":false,"prerelease":false}}"#
            );
            assert_eq!(
                check_with_response("200 OK", &body, "1.1.0"),
                UpdateCheck::Current
            );
        }
    }

    #[test]
    fn draft_and_prerelease_releases_are_rejected() {
        for flags in [
            r#""draft":true,"prerelease":false"#,
            r#""draft":false,"prerelease":true"#,
        ] {
            let body = format!(
                r#"{{"tag_name":"v2.0.0","html_url":"https://github.com/example/release",{flags}}}"#
            );
            assert!(matches!(
                check_with_response("200 OK", &body, "1.1.0"),
                UpdateCheck::Failed(_)
            ));
        }
    }

    #[test]
    fn missing_release_is_reported() {
        assert_eq!(
            check_with_response("404 Not Found", r#"{"message":"Not Found"}"#, "1.1.0"),
            UpdateCheck::Failed(
                "No published GitHub Release was found. Publish a release to enable update checks."
                    .into()
            )
        );
    }

    #[test]
    fn malformed_release_version_is_reported() {
        let result = check_with_response(
            "200 OK",
            r#"{"tag_name":"not-semver","html_url":"https://github.com/example/release","draft":false,"prerelease":false}"#,
            "1.1.0",
        );

        assert!(matches!(result, UpdateCheck::Failed(_)));
    }

    #[test]
    fn trending_topics_are_normalized_and_ranked() {
        let posts = [FeedPostData {
            id: "post-id".into(),
            author_id: "author-id".into(),
            author: "Member".into(),
            handle: "member".into(),
            author_location: "".into(),
            content: "#Hip_Hop #comedy #hip_hop, #COMEDY!".into(),
            hashtags: vec!["#Hip_Hop".into(), "#comedy".into()],
            engagement_score: 0,
            search_text: String::new(),
            media_label: "".into(),
            media_url: "".into(),
            media_type: "".into(),
            author_avatar_url: "".into(),
            sharp_count: 0,
            boza_count: 0,
            heart_count: 0,
            comments_count: 0,
            views_count: 0,
            has_boza: false,
            has_heart: false,
        }];

        let topics = trending_topics(&posts);

        assert_eq!(topics.len(), 2);
        assert_eq!(topics[0].tag, "comedy");
        assert_eq!(topics[0].count, "2 posts");
        assert_eq!(topics[1].tag, "hip_hop");
        assert_eq!(topics[1].count, "2 posts");
    }

    #[test]
    fn feed_filters_search_tags_and_sort_trending_posts() {
        let posts = vec![
            test_feed_post("first", "#StreetCulture Soweto", "", 4),
            test_feed_post("second", "#StreetCulture dance", "image", 9),
            test_feed_post("third", "#Music Mzansi", "video", 2),
        ];

        let trending = filter_feed_posts(posts.clone(), "TRENDING", "streetculture", "");
        assert_eq!(
            trending
                .iter()
                .map(|post| post.id.as_str())
                .collect::<Vec<_>>(),
            vec!["second", "first"]
        );

        let explore = filter_feed_posts(posts, "EXPLORE", "", "music");
        assert_eq!(
            explore
                .iter()
                .map(|post| post.id.as_str())
                .collect::<Vec<_>>(),
            vec!["third"]
        );
    }

    #[test]
    fn text_posts_require_content_within_database_limit() {
        assert_eq!(
            validate_text_post("  "),
            Err("Write something before publishing your post.".into())
        );
        assert_eq!(validate_text_post(&"a".repeat(3000)).unwrap().len(), 3000);
        assert!(validate_text_post(&"a".repeat(3001)).is_err());
    }

    #[test]
    fn post_hashtags_are_deduplicated_and_normalized() {
        assert_eq!(
            tags_from_content("Hello #StreetCulture, #streetculture #Mzansi!"),
            vec!["#mzansi".to_string(), "#streetculture".to_string()]
        );
    }

    #[test]
    fn media_origin_must_match_configured_service() {
        let configured = Url::parse("https://media.example.test").unwrap();
        let same_origin_url = Url::parse("https://media.example.test/posts/file.mp4").unwrap();
        let other_host = Url::parse("https://attacker.example.test/file.mp4").unwrap();
        let other_port = Url::parse("https://media.example.test:8443/file.mp4").unwrap();
        let insecure = Url::parse("http://media.example.test/file.mp4").unwrap();

        assert!(same_origin(&same_origin_url, &configured));
        assert!(!same_origin(&other_host, &configured));
        assert!(!same_origin(&other_port, &configured));
        assert!(!same_origin(&insecure, &configured));
    }

    #[test]
    fn media_extension_requires_a_supported_type_and_format() {
        let video_url = Url::parse("https://media.example.test/clip.mp4").unwrap();
        let image_url = Url::parse("https://media.example.test/photo.png").unwrap();

        assert_eq!(
            media_extension("video", "video/mp4", &video_url),
            Some("mp4")
        );
        assert_eq!(
            media_extension("video", "application/octet-stream", &video_url),
            Some("mp4")
        );
        assert_eq!(
            media_extension("image", "image/png", &image_url),
            Some("png")
        );
        assert_eq!(media_extension("video", "image/png", &image_url), None);
    }

    #[test]
    fn signup_validation_matches_age_and_terms_requirements() {
        let today = (2026, 12, 4);
        assert!(validate_signup_details_on("Member", "Soweto", "2008-12-04", true, today).is_ok());
        assert_eq!(
            validate_signup_details_on("Member", "Soweto", "2008-12-05", true, today),
            Err("You must be at least 18 years old to create a KasiVibe account.".into())
        );
        assert_eq!(
            validate_signup_details_on("Member", "Soweto", "2008-12-04", false, today),
            Err("Please agree to the Terms and Conditions to create an account.".into())
        );
    }

    #[test]
    fn signup_validation_rejects_malformed_and_impossible_birth_dates() {
        let today = (2026, 12, 4);
        assert_eq!(
            validate_signup_details_on("Member", "Soweto", "2008/12/04", true, today),
            Err("Enter your date of birth in YYYY-MM-DD format.".into())
        );
        assert_eq!(
            validate_signup_details_on("Member", "Soweto", "2008-02-30", true, today),
            Err("Enter a valid date of birth.".into())
        );
    }

    #[test]
    fn signup_response_accepts_nested_and_flat_user_shapes() {
        let nested: SignupResponse = serde_json::from_value(serde_json::json!({
            "access_token": "token",
            "user": { "id": "nested-user" }
        }))
        .unwrap();
        assert_eq!(nested.access_token, "token");
        assert_eq!(nested.user.unwrap().id, "nested-user");

        let flat: SignupResponse =
            serde_json::from_value(serde_json::json!({ "id": "flat-user" })).unwrap();
        assert!(flat.access_token.is_empty());
        assert_eq!(flat.id.as_deref(), Some("flat-user"));
    }

    #[test]
    fn auth_session_persists_until_removed() {
        let directory = std::env::temp_dir().join(format!(
            "kasivibe-session-test-{}-{}",
            std::process::id(),
            SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        fs::create_dir(&directory).unwrap();
        let path = directory.join("session.json");
        let state = Mutex::new(None);
        let session = AuthSession {
            supabase_url: "https://project.example.test".into(),
            publishable_key: "public-test-key".into(),
            access_token: "access-test-token".into(),
            refresh_token: "refresh-test-token".into(),
            expires_at: 123,
            user_id: "test-user".into(),
        };

        store_auth_session(&state, session.clone(), Some(&path)).unwrap();
        let saved = load_saved_auth_session(&path).unwrap().unwrap();
        assert_eq!(saved.refresh_token, session.refresh_token);
        assert_eq!(state.lock().unwrap().as_ref().unwrap().user_id, "test-user");

        remove_saved_auth_session(Some(&path)).unwrap();
        assert!(load_saved_auth_session(&path).unwrap().is_none());
        fs::remove_dir(directory).unwrap();
    }
}

fn refresh_update_status(window: Weak<MainWindow>) {
    std::thread::spawn(move || {
        let result = check_for_update();
        let _ = slint::invoke_from_event_loop(move || {
            if let Some(window) = window.upgrade() {
                match result {
                    UpdateCheck::Current => {
                        window.set_update_link("".into());
                    }
                    UpdateCheck::Available { url, .. } => {
                        window.set_update_link(url.into());
                    }
                    UpdateCheck::Failed(message) => {
                        eprintln!("Could not check for a KasiVibe update: {message}");
                        window.set_update_link("".into());
                    }
                }
            }
        });
    });
}

fn clear_auth_form(window: &MainWindow) {
    window.set_show_auth(false);
    window.set_show_terms(false);
    window.set_auth_mode("SIGN_UP".into());
    window.set_auth_email("".into());
    window.set_auth_password("".into());
    window.set_auth_display_name("".into());
    window.set_auth_country("South Africa".into());
    window.set_auth_kasi("".into());
    window.set_auth_date_of_birth("".into());
    window.set_auth_confirmation_code("".into());
    window.set_auth_accepted_terms(false);
    window.set_auth_show_password(false);
    window.set_auth_loading(false);
    window.set_auth_resending(false);
    window.set_requires_email_confirmation(false);
    window.set_auth_error("".into());
    window.set_auth_info("".into());
}

fn show_signed_in_feed(
    window: &MainWindow,
    feed: FeedData,
    video_manager: &Arc<Mutex<VideoPlaybackManager>>,
) -> AuthSession {
    if let Ok(mut guard) = video_manager.lock() {
        guard.stop_all();
    }
    let session = feed.session.clone();
    window.set_viewer_id(feed.viewer_id.into());
    window.set_viewer_name(feed.viewer_name.into());
    window.set_viewer_avatar_url(feed.viewer_avatar_url.clone().into());
    window.set_viewer_avatar_image(slint::Image::default());
    window.set_viewer_has_avatar(false);
    window.set_viewer_handle(feed.viewer_handle.into());
    window.set_viewer_bio(feed.viewer_bio.into());
    window.set_viewer_kasi(feed.viewer_kasi.into());
    window.set_viewer_country(feed.viewer_country.into());
    window.set_viewer_followers_count(feed.viewer_followers_count.min(i32::MAX as u64) as i32);
    window.set_viewer_following_count(feed.viewer_following_count.min(i32::MAX as u64) as i32);
    window.set_viewer_posts_count(feed.viewer_posts_count.min(i32::MAX as u64) as i32);
    let avatar_urls = feed
        .posts
        .iter()
        .map(|post| post.author_avatar_url.clone())
        .chain(
            feed.profiles
                .iter()
                .map(|profile| profile.avatar_url.clone()),
        )
        .chain(
            feed.suggested_profiles
                .iter()
                .map(|profile| profile.avatar_url.to_string()),
        )
        .chain(std::iter::once(feed.viewer_avatar_url.clone()))
        .filter(|url| !url.is_empty())
        .collect::<Vec<_>>();
    let preview_urls = feed
        .posts
        .iter()
        .enumerate()
        .filter(|(_, post)| post.media_type == "image")
        .take(MAX_INLINE_PREVIEWS)
        .map(|(index, post)| (index, post.media_url.clone()))
        .collect::<Vec<_>>();
    let video_preview_urls = feed
        .posts
        .iter()
        .enumerate()
        .filter(|(_, post)| post.media_type == "video")
        .map(|(index, post)| (index, post.id.clone(), post.media_url.clone()))
        .collect::<Vec<_>>();
    let posts = feed
        .posts
        .into_iter()
        .map(|post| FeedPost {
            id: post.id.into(),
            author_id: post.author_id.into(),
            author: post.author.into(),
            handle: post.handle.into(),
            author_location: post.author_location.into(),
            content: post.content.into(),
            hashtags: ModelRc::new(VecModel::from(
                post.hashtags
                    .into_iter()
                    .map(slint::SharedString::from)
                    .collect::<Vec<_>>(),
            )),
            search_text: post.search_text.into(),
            engagement_score: post.engagement_score,
            media_label: post.media_label.into(),
            media_url: post.media_url.into(),
            media_type: post.media_type.into(),
            author_avatar_url: post.author_avatar_url.into(),
            author_avatar_image: slint::Image::default(),
            has_author_avatar: false,
            media_image: slint::Image::default(),
            has_preview: false,
            sharp_count: post.sharp_count.min(i32::MAX as u64) as i32,
            boza_count: post.boza_count.min(i32::MAX as u64) as i32,
            heart_count: post.heart_count.min(i32::MAX as u64) as i32,
            comments_count: post.comments_count.min(i32::MAX as u64) as i32,
            views_count: post.views_count.min(i32::MAX as u64) as i32,
            has_boza: post.has_boza,
            has_heart: post.has_heart,
            is_playing: false,
        })
        .collect::<Vec<_>>();
    window.set_feed_posts(ModelRc::new(VecModel::from(posts.clone())));
    window.set_visible_feed_posts(ModelRc::new(VecModel::from(posts)));
    window.set_profiles(ModelRc::new(VecModel::from(
        feed.profiles
            .into_iter()
            .map(|profile| CommunityProfile {
                id: profile.id.into(),
                name: profile.name.into(),
                handle: profile.handle.into(),
                bio: profile.bio.into(),
                kasi: profile.kasi.into(),
                country: profile.country.into(),
                avatar_url: profile.avatar_url.into(),
                avatar_image: slint::Image::default(),
                has_avatar: false,
                followers_count: profile.followers_count.min(i32::MAX as u64) as i32,
                following_count: profile.following_count.min(i32::MAX as u64) as i32,
                posts_count: profile.posts_count.min(i32::MAX as u64) as i32,
            })
            .collect::<Vec<_>>(),
    )));
    window.set_suggested_profiles(ModelRc::new(VecModel::from(
        feed.suggested_profiles
            .into_iter()
            .map(|profile| SuggestedProfile {
                id: profile.id.into(),
                name: profile.name.into(),
                handle: profile.handle.into(),
                initial: profile.initial.into(),
                avatar_url: profile.avatar_url.into(),
                avatar_image: slint::Image::default(),
                has_avatar: false,
            })
            .collect::<Vec<_>>(),
    )));
    window.set_trending_topics(ModelRc::new(VecModel::from(feed.trending_topics)));
    window.set_active_tab("HOME".into());
    window.set_search_query("".into());
    window.set_selected_tag_filter("".into());
    window.set_signed_in(true);
    window.set_show_app(true);
    clear_auth_form(window);
    load_inline_previews(window.as_weak(), preview_urls);
    load_video_previews(window.as_weak(), video_preview_urls);
    load_avatar_previews(window.as_weak(), avatar_urls);
    session
}

fn slint_feed_post(post: FeedPostData) -> FeedPost {
    FeedPost {
        id: post.id.into(),
        author_id: post.author_id.into(),
        author: post.author.into(),
        handle: post.handle.into(),
        author_location: post.author_location.into(),
        content: post.content.into(),
        hashtags: ModelRc::new(VecModel::from(
            post.hashtags
                .into_iter()
                .map(slint::SharedString::from)
                .collect::<Vec<_>>(),
        )),
        search_text: post.search_text.into(),
        engagement_score: post.engagement_score,
        media_label: post.media_label.into(),
        media_url: post.media_url.into(),
        media_type: post.media_type.into(),
        author_avatar_url: post.author_avatar_url.into(),
        author_avatar_image: slint::Image::default(),
        has_author_avatar: false,
        media_image: slint::Image::default(),
        has_preview: false,
        sharp_count: post.sharp_count.min(i32::MAX as u64) as i32,
        boza_count: post.boza_count.min(i32::MAX as u64) as i32,
        heart_count: post.heart_count.min(i32::MAX as u64) as i32,
        comments_count: post.comments_count.min(i32::MAX as u64) as i32,
        views_count: post.views_count.min(i32::MAX as u64) as i32,
        has_boza: post.has_boza,
        has_heart: post.has_heart,
        is_playing: false,
    }
}

fn filter_feed_posts(
    mut posts: Vec<FeedPost>,
    active_tab: &str,
    search_query: &str,
    selected_tag: &str,
) -> Vec<FeedPost> {
    match active_tab {
        "TRENDING" => posts.sort_by(|left, right| {
            right
                .engagement_score
                .cmp(&left.engagement_score)
                .then_with(|| left.id.cmp(&right.id))
        }),
        "EXPLORE" => posts.retain(|post| post.media_type != ""),
        _ => {}
    }
    let query = search_query.trim().to_lowercase();
    let normalized_query = query.trim_start_matches(|character| matches!(character, '@' | '#'));
    let tag = selected_tag.trim().trim_start_matches('#').to_lowercase();
    posts
        .into_iter()
        .filter(|post| {
            let matches_search = query.is_empty()
                || post.search_text.to_lowercase().contains(&query)
                || (!normalized_query.is_empty()
                    && post.search_text.to_lowercase().contains(normalized_query));
            let post_tags = (0..post.hashtags.row_count())
                .filter_map(|index| post.hashtags.row_data(index))
                .any(|hashtag| {
                    hashtag
                        .trim()
                        .trim_start_matches('#')
                        .eq_ignore_ascii_case(&tag)
                });
            let matches_tag = tag.is_empty() || post_tags;
            matches_search && matches_tag
        })
        .collect()
}

fn refresh_visible_feed(window: &MainWindow) {
    let posts_model = window.get_feed_posts();
    let posts = (0..posts_model.row_count())
        .filter_map(|index| posts_model.row_data(index))
        .collect::<Vec<_>>();
    let filtered = filter_feed_posts(
        posts,
        window.get_active_tab().as_str(),
        window.get_search_query().as_str(),
        window.get_selected_tag_filter().as_str(),
    );
    window.set_visible_feed_posts(ModelRc::new(VecModel::from(filtered)));

    let query = window.get_search_query().trim().to_lowercase();
    let normalized_query = query.trim_start_matches(|character| matches!(character, '@' | '#'));
    let profiles_model = window.get_profiles();
    let profiles = (0..profiles_model.row_count())
        .filter_map(|index| profiles_model.row_data(index))
        .filter(|profile| {
            profile.id != window.get_viewer_id()
                && !query.is_empty()
                && (profile.name.to_lowercase().contains(&query)
                    || profile.handle.to_lowercase().contains(&normalized_query))
        })
        .take(5)
        .collect::<Vec<_>>();
    window.set_search_profiles(ModelRc::new(VecModel::from(profiles)));
}

fn community_profile_from_slint(profile: CommunityProfile) -> CommunityProfileData {
    CommunityProfileData {
        id: profile.id.to_string(),
        name: profile.name.to_string(),
        handle: profile.handle.to_string(),
        bio: profile.bio.to_string(),
        kasi: profile.kasi.to_string(),
        country: profile.country.to_string(),
        avatar_url: profile.avatar_url.to_string(),
        followers_count: profile.followers_count.max(0) as u64,
        following_count: profile.following_count.max(0) as u64,
        posts_count: profile.posts_count.max(0) as u64,
    }
}

fn show_profile(window: &MainWindow, profile: CommunityProfileData) {
    window.set_profile_id(profile.id.into());
    window.set_profile_name(profile.name.into());
    window.set_profile_avatar_url(profile.avatar_url.clone().into());
    window.set_profile_avatar_image(slint::Image::default());
    window.set_profile_has_avatar(false);
    window.set_profile_handle(profile.handle.into());
    window.set_profile_bio(profile.bio.into());
    window.set_profile_location(
        [profile.kasi, profile.country]
            .into_iter()
            .filter(|value| !value.is_empty())
            .collect::<Vec<_>>()
            .join(", ")
            .into(),
    );
    window.set_profile_counts(
        format!(
            "{} posts   {} followers   {} following",
            profile.posts_count, profile.followers_count, profile.following_count
        )
        .into(),
    );
    window.set_show_profile(true);
    load_avatar_previews(window.as_weak(), vec![profile.avatar_url]);
}

fn set_message_inbox(window: &MainWindow, inbox: MessageInboxData) {
    window.set_unread_messages_label(
        if inbox.unread_count > 9 {
            "9+".to_string()
        } else if inbox.unread_count > 0 {
            inbox.unread_count.to_string()
        } else {
            String::new()
        }
        .into(),
    );
    let existing_conversations = window.get_message_conversations();
    let existing_avatars = (0..existing_conversations.row_count())
        .filter_map(|index| existing_conversations.row_data(index))
        .filter(|conversation| conversation.has_avatar)
        .map(|conversation| {
            (
                conversation.avatar_url.to_string(),
                conversation.avatar_image,
            )
        })
        .collect::<std::collections::HashMap<_, _>>();
    let avatar_urls = inbox
        .conversations
        .iter()
        .filter(|conversation| !existing_avatars.contains_key(&conversation.peer_avatar_url))
        .map(|conversation| conversation.peer_avatar_url.clone())
        .filter(|url| !url.is_empty())
        .collect();
    window.set_message_conversations(ModelRc::new(VecModel::from(
        inbox
            .conversations
            .into_iter()
            .map(|conversation| {
                let avatar_url = conversation.peer_avatar_url;
                let avatar_image = existing_avatars
                    .get(&avatar_url)
                    .cloned()
                    .unwrap_or_default();
                let has_avatar = existing_avatars.contains_key(&avatar_url);
                MessageConversation {
                    peer_id: conversation.peer_id.into(),
                    name: conversation.peer_name.into(),
                    handle: conversation.peer_handle.into(),
                    content: conversation.content.into(),
                    time: conversation.time.into(),
                    unread_count: conversation.unread_count.min(i32::MAX as u64) as i32,
                    avatar_url: avatar_url.into(),
                    avatar_image,
                    has_avatar,
                }
            })
            .collect::<Vec<_>>(),
    )));
    load_avatar_previews(window.as_weak(), avatar_urls);
}

fn set_conversation_messages(window: &MainWindow, messages: Vec<ConversationMessageData>) {
    let existing_messages = window.get_conversation_messages();
    let existing_avatars = (0..existing_messages.row_count())
        .filter_map(|index| existing_messages.row_data(index))
        .filter(|message| message.has_sender_avatar)
        .map(|message| {
            (
                message.sender_avatar_url.to_string(),
                message.sender_avatar_image,
            )
        })
        .collect::<std::collections::HashMap<_, _>>();
    let avatar_urls = messages
        .iter()
        .filter(|message| !existing_avatars.contains_key(&message.sender_avatar_url))
        .map(|message| message.sender_avatar_url.clone())
        .filter(|url| !url.is_empty())
        .collect();
    window.set_conversation_messages(ModelRc::new(VecModel::from(
        messages
            .into_iter()
            .map(|message| {
                let avatar_url = message.sender_avatar_url;
                let avatar_image = existing_avatars
                    .get(&avatar_url)
                    .cloned()
                    .unwrap_or_default();
                let has_sender_avatar = existing_avatars.contains_key(&avatar_url);
                ConversationMessage {
                    id: message.id.into(),
                    sender_id: message.sender_id.into(),
                    sender_name: message.sender_name.into(),
                    sender_avatar_url: avatar_url.into(),
                    sender_avatar_image: avatar_image,
                    has_sender_avatar,
                    content: message.content.into(),
                    time: message.time.into(),
                }
            })
            .collect::<Vec<_>>(),
    )));
    load_avatar_previews(window.as_weak(), avatar_urls);
}

fn update_post_reaction(window: &MainWindow, post_id: &str, reaction_type: &str, enabled: bool) {
    let posts = window.get_feed_posts();
    for index in 0..posts.row_count() {
        let Some(mut post) = posts.row_data(index) else {
            continue;
        };
        if post.id != post_id {
            continue;
        }
        match reaction_type {
            "boza" if post.has_boza != enabled => {
                post.has_boza = enabled;
                post.boza_count = if enabled {
                    post.boza_count.saturating_add(1)
                } else {
                    post.boza_count.saturating_sub(1)
                };
            }
            "heart" if post.has_heart != enabled => {
                post.has_heart = enabled;
                post.heart_count = if enabled {
                    post.heart_count.saturating_add(1)
                } else {
                    post.heart_count.saturating_sub(1)
                };
            }
            _ => return,
        }
        post.engagement_score = post.sharp_count.saturating_add(post.boza_count);
        posts.set_row_data(index, post);
        refresh_visible_feed(window);
        return;
    }
}

fn increment_post_comment_count(window: &MainWindow, post_id: &str) {
    let posts = window.get_feed_posts();
    for index in 0..posts.row_count() {
        let Some(mut post) = posts.row_data(index) else {
            continue;
        };
        if post.id == post_id {
            post.comments_count = post.comments_count.saturating_add(1);
            posts.set_row_data(index, post);
            refresh_visible_feed(window);
            return;
        }
    }
}

fn set_post_comments(window: &MainWindow, comments: Vec<PostCommentData>) {
    let avatar_urls = comments
        .iter()
        .map(|comment| comment.avatar_url.clone())
        .filter(|url| !url.is_empty())
        .collect();
    window.set_post_comments(ModelRc::new(VecModel::from(
        comments
            .into_iter()
            .map(|comment| PostComment {
                id: comment.id.into(),
                author: comment.author.into(),
                handle: comment.handle.into(),
                avatar_url: comment.avatar_url.into(),
                avatar_image: slint::Image::default(),
                has_avatar: false,
                content: comment.content.into(),
                time: comment.time.into(),
            })
            .collect::<Vec<_>>(),
    )));
    load_avatar_previews(window.as_weak(), avatar_urls);
}

fn get_auth_session(state: &Mutex<Option<AuthSession>>) -> Result<AuthSession, String> {
    state
        .lock()
        .map_err(|_| {
            "The sign-in session is unavailable. Restart the app and sign in again.".to_string()
        })?
        .clone()
        .ok_or_else(|| "Sign in to use this feature.".to_string())
}

fn auth_session_path() -> Result<PathBuf, String> {
    #[cfg(target_os = "windows")]
    let root = std::env::var_os("APPDATA")
        .map(PathBuf::from)
        .ok_or_else(|| "The Windows application data directory is unavailable.".to_string())?;

    #[cfg(target_os = "macos")]
    let root = std::env::var_os("HOME")
        .map(PathBuf::from)
        .ok_or_else(|| "The user home directory is unavailable.".to_string())?
        .join("Library/Application Support");

    #[cfg(target_os = "linux")]
    let root = std::env::var_os("XDG_CONFIG_HOME")
        .map(PathBuf::from)
        .filter(|path| path.is_absolute())
        .or_else(|| std::env::var_os("HOME").map(|home| PathBuf::from(home).join(".config")))
        .ok_or_else(|| "The user configuration directory is unavailable.".to_string())?;

    #[cfg(target_os = "android")]
    let root = std::env::var_os("HOME")
        .or_else(|| std::env::var_os("TMPDIR"))
        .map(PathBuf::from)
        .ok_or_else(|| "The Android application data directory is unavailable.".to_string())?;

    #[cfg(not(any(
        target_os = "windows",
        target_os = "macos",
        target_os = "linux",
        target_os = "android"
    )))]
    let root = std::env::temp_dir();

    let directory = root.join("KasiVibe");
    fs::create_dir_all(&directory)
        .map_err(|error| format!("Could not create the sign-in data directory: {error}"))?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(&directory, fs::Permissions::from_mode(0o700))
            .map_err(|error| format!("Could not secure the sign-in data directory: {error}"))?;
    }
    Ok(directory.join("session.json"))
}

fn store_auth_session(
    state: &Mutex<Option<AuthSession>>,
    session: AuthSession,
    session_path: Option<&Path>,
) -> Result<(), String> {
    let path = session_path.ok_or_else(|| {
        "The sign-in session cannot persist because its storage directory is unavailable."
            .to_string()
    })?;
    let serialized = serde_json::to_vec(&session)
        .map_err(|error| format!("Could not encode the sign-in session: {error}"))?;
    let mut options = OpenOptions::new();
    options.write(true).create(true).truncate(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(0o600);
    }
    let mut file = options
        .open(path)
        .map_err(|error| format!("Could not save the sign-in session: {error}"))?;
    file.write_all(&serialized)
        .map_err(|error| format!("Could not save the sign-in session: {error}"))?;
    state
        .lock()
        .map_err(|_| "The sign-in session state is unavailable.".to_string())
        .map(|mut current| *current = Some(session))
}

fn load_saved_auth_session(session_path: &Path) -> Result<Option<AuthSession>, String> {
    let serialized = match fs::read(session_path) {
        Ok(serialized) => serialized,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(error) => return Err(format!("Could not read the saved sign-in session: {error}")),
    };
    serde_json::from_slice(&serialized)
        .map(Some)
        .map_err(|error| format!("Could not read the saved sign-in session: {error}"))
}

fn restore_auth_session(session: AuthSession) -> Result<FeedData, String> {
    let (supabase_url, publishable_key, client) = supabase_client()?;
    let response = client
        .post(format!(
            "{supabase_url}/auth/v1/token?grant_type=refresh_token"
        ))
        .header("apikey", &publishable_key)
        .json(&serde_json::json!({ "refresh_token": session.refresh_token }))
        .send()
        .map_err(|error| format!("Could not restore the saved sign-in: {error}"))?
        .error_for_status()
        .map_err(|error| format!("Could not restore the saved sign-in: {error}"))?
        .json::<AuthResponse>()
        .map_err(|error| format!("Could not read the restored sign-in: {error}"))?;
    load_feed_for_session(supabase_url, publishable_key, client, response)
}

fn remove_saved_auth_session(session_path: Option<&Path>) -> Result<(), String> {
    let path = session_path
        .ok_or_else(|| "The saved sign-in session could not be located.".to_string())?;
    match fs::remove_file(path) {
        Ok(()) => Ok(()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(format!(
            "Could not remove the saved sign-in session: {error}"
        )),
    }
}

fn refresh_message_inbox_async(
    window: Weak<MainWindow>,
    session_state: Arc<Mutex<Option<AuthSession>>>,
) {
    if let Some(window) = window.upgrade() {
        window.set_message_loading(true);
        window.set_message_error("".into());
    }
    std::thread::spawn(move || {
        let result =
            get_auth_session(&session_state).and_then(|session| load_message_inbox(&session));
        let window_for_dispatch = window.clone();
        let dispatch_result = slint::invoke_from_event_loop(move || {
            if let Some(window) = window_for_dispatch.upgrade() {
                window.set_message_loading(false);
                match result {
                    Ok(inbox) => {
                        set_message_inbox(&window, inbox);
                        window.set_message_error("".into());
                    }
                    Err(error) => window.set_message_error(error.into()),
                }
            }
        });
        if let Err(error) = dispatch_result {
            eprintln!("Could not update the message inbox: {error}");
        }
    });
}

fn start_message_polling(
    window: Weak<MainWindow>,
    session_state: Arc<Mutex<Option<AuthSession>>>,
    poll_state: Arc<Mutex<MessagePollState>>,
) {
    std::thread::spawn(move || {
        let mut idle_ticks: u8 = 0;
        loop {
            std::thread::sleep(Duration::from_secs(5));

            let poll = match poll_state.lock() {
                Ok(state) => state.clone(),
                Err(_) => {
                    eprintln!("Could not read the message polling state.");
                    break;
                }
            };
            if window.upgrade().is_none() {
                break;
            }
            if !poll.inbox_open {
                idle_ticks = idle_ticks.wrapping_add(1);
                if idle_ticks % 3 != 0 {
                    continue;
                }
            } else {
                idle_ticks = 0;
            }
            let Ok(session) = get_auth_session(&session_state) else {
                continue;
            };

            let result = (|| {
                let inbox = load_message_inbox(&session)?;
                let conversation = if poll.inbox_open {
                    poll.peer_id
                        .as_deref()
                        .map(|peer_id| load_message_conversation(&session, peer_id))
                        .transpose()?
                } else {
                    None
                };
                Ok::<_, String>((inbox, conversation))
            })();
            let window_for_dispatch = window.clone();
            let dispatch_result = slint::invoke_from_event_loop(move || {
                if let Some(window) = window_for_dispatch.upgrade() {
                    match result {
                        Ok((inbox, conversation)) => {
                            if window.get_show_messages() {
                                set_message_inbox(&window, inbox);
                                if let Some((peer, messages)) = conversation {
                                    if window.get_selected_message_peer_id() == peer.id.as_str() {
                                        window.set_selected_message_peer_name(peer.name.into());
                                        window.set_selected_message_peer_handle(peer.handle.into());
                                        set_conversation_messages(&window, messages);
                                    }
                                }
                                window.set_message_error("".into());
                            } else {
                                let label = if inbox.unread_count == 0 {
                                    String::new()
                                } else if inbox.unread_count > 99 {
                                    "99+".into()
                                } else {
                                    inbox.unread_count.to_string()
                                };
                                window.set_unread_messages_label(label.into());
                            }
                        }
                        Err(error) => {
                            if window.get_show_messages() {
                                window.set_message_error(error.into());
                            }
                        }
                    }
                }
            });
            if let Err(error) = dispatch_result {
                eprintln!("Could not refresh the message inbox: {error}");
                break;
            }
        }
    });
}

fn open_message_conversation_async(
    window: Weak<MainWindow>,
    session_state: Arc<Mutex<Option<AuthSession>>>,
    peer_id: String,
) {
    if let Some(window) = window.upgrade() {
        window.set_message_loading(true);
        window.set_message_error("".into());
        window.set_conversation_messages(ModelRc::new(VecModel::from(Vec::new())));
    }
    std::thread::spawn(move || {
        let result = get_auth_session(&session_state).and_then(|session| {
            let (peer, messages) = load_message_conversation(&session, &peer_id)?;
            let inbox = load_message_inbox(&session)?;
            Ok((peer, messages, inbox))
        });
        let dispatch_result = slint::invoke_from_event_loop(move || {
            if let Some(window) = window.upgrade() {
                window.set_message_loading(false);
                match result {
                    Ok((peer, messages, inbox)) => {
                        window.set_selected_message_peer_id(peer.id.clone().into());
                        window.set_selected_message_peer_name(peer.name.clone().into());
                        window.set_selected_message_peer_handle(peer.handle.clone().into());
                        window.set_selected_message_peer_avatar_url(peer.avatar_url.clone().into());
                        window.set_selected_message_peer_avatar_image(slint::Image::default());
                        window.set_selected_message_peer_has_avatar(false);
                        set_conversation_messages(&window, messages);
                        set_message_inbox(&window, inbox);
                        window.set_message_error("".into());
                        load_avatar_previews(window.as_weak(), vec![peer.avatar_url]);
                    }
                    Err(error) => window.set_message_error(error.into()),
                }
            }
        });
        if let Err(error) = dispatch_result {
            eprintln!("Could not update the conversation: {error}");
        }
    });
}

fn load_inline_previews(window: Weak<MainWindow>, previews: Vec<(usize, String)>) {
    if previews.is_empty() {
        return;
    }

    std::thread::spawn(move || {
        for (index, url) in previews {
            let result = download_inline_image(&url);
            let window = window.clone();
            let url_for_update = url.clone();
            let dispatch_result = slint::invoke_from_event_loop(move || {
                if let Some(window) = window.upgrade() {
                    let feed_posts = window.get_feed_posts();
                    if let Some(mut post) = feed_posts.row_data(index) {
                        if post.media_url.as_str() != url_for_update
                            || post.media_type.as_str() != "image"
                        {
                            return;
                        }
                        match result {
                            Ok((bytes, extension)) => {
                                match slint::Image::load_from_data(&bytes, Some(&extension)) {
                                    Ok(image) => {
                                        post.media_image = image;
                                        post.has_preview = true;
                                        post.media_label = "Image attachment".into();
                                    }
                                    Err(error) => {
                                        post.media_label =
                                            format!("Could not decode the image preview: {error}")
                                                .into();
                                    }
                                }
                            }
                            Err(error) => post.media_label = error.into(),
                        }
                        feed_posts.set_row_data(index, post);
                        refresh_visible_feed(&window);
                    }
                }
            });
            if let Err(error) = dispatch_result {
                eprintln!("Could not update an image preview: {error}");
                return;
            }
        }
    });
}

fn download_video_poster(raw_url: &str) -> Result<Vec<u8>, String> {
    let api_url = std::env::var("EXPO_PUBLIC_R2_MEDIA_API_URL")
        .ok()
        .filter(|value| !value.trim().is_empty())
        .or_else(|| {
            bundled_public_setting("EXPO_PUBLIC_R2_MEDIA_API_URL").map(str::to_owned)
        })
        .ok_or_else(|| "The Cloudflare video poster service is not configured.".to_string())?;
    let mut endpoint =
        Url::parse(&api_url).map_err(|error| format!("Invalid video poster service URL: {error}"))?;
    let path = endpoint.path().trim_end_matches('/');
    endpoint.set_path(&format!("{path}/thumbnail"));
    endpoint.set_query(None);
    endpoint.query_pairs_mut().append_pair("url", raw_url);

    let response = shared_media_client()?
        .get(endpoint)
        .send()
        .map_err(|error| format!("Could not request the video poster: {error}"))?;
    if !response.status().is_success() {
        return Err(format!(
            "The video poster service returned HTTP {}.",
            response.status()
        ));
    }
    if response
        .content_length()
        .is_some_and(|length| length > MAX_INLINE_IMAGE_BYTES)
    {
        return Err("The video poster exceeds the 5 MB limit.".into());
    }

    let mut bytes = Vec::new();
    response
        .take(MAX_INLINE_IMAGE_BYTES + 1)
        .read_to_end(&mut bytes)
        .map_err(|error| format!("Could not read the video poster: {error}"))?;
    if bytes.is_empty() || bytes.len() as u64 > MAX_INLINE_IMAGE_BYTES {
        return Err("The video poster is empty or exceeds the 5 MB limit.".into());
    }
    Ok(bytes)
}

fn load_video_previews(window: Weak<MainWindow>, previews: Vec<(usize, String, String)>) {
    if previews.is_empty() {
        return;
    }

    std::thread::spawn(move || {
        for (index, post_id, url) in previews {
            let result = download_video_poster(&url);
            if let Err(error) = &result {
                eprintln!("Could not load a preview for video post {post_id}: {error}");
            }

            let window = window.clone();
            let post_id_for_update = post_id.clone();
            let url_for_update = url.clone();
            let dispatch_result = slint::invoke_from_event_loop(move || {
                if let Some(window) = window.upgrade() {
                    let feed_posts = window.get_feed_posts();
                    if let Some(mut post) = feed_posts.row_data(index) {
                        if post.id.as_str() != post_id_for_update
                            || post.media_url.as_str() != url_for_update
                            || post.media_type.as_str() != "video"
                        {
                            return;
                        }
                        match result {
                            Ok(bytes) => {
                                match slint::Image::load_from_data(&bytes, Some("jpg")) {
                                    Ok(image) => {
                                        post.media_image = image;
                                        post.has_preview = true;
                                    }
                                    Err(error) => {
                                        eprintln!(
                                            "Could not decode the video poster for post {post_id_for_update}: {error}"
                                        );
                                        post.media_label = "Video preview unavailable".into();
                                    }
                                }
                            }
                            Err(_) => post.media_label = "Video preview unavailable".into(),
                        }
                        feed_posts.set_row_data(index, post);
                        refresh_visible_feed(&window);
                    }
                }
            });
            if let Err(error) = dispatch_result {
                eprintln!("Could not update a video preview: {error}");
                return;
            }
        }
    });
}

#[cfg(not(target_os = "android"))]
fn probe_video_dimensions(path: &Path) -> Option<(u32, u32)> {
    let output = std::process::Command::new("ffprobe")
        .args([
            "-v",
            "error",
            "-select_streams",
            "v:0",
            "-show_entries",
            "stream=width,height",
            "-of",
            "csv=p=0:s=x",
        ])
        .arg(path)
        .output()
        .ok()?;
    if !output.status.success() {
        return None;
    }
    let text = String::from_utf8_lossy(&output.stdout);
    let (w_str, h_str) = text.trim().split_once('x')?;
    let w = w_str.trim().parse::<u32>().ok()?;
    let h = h_str.trim().parse::<u32>().ok()?;
    if w == 0 || h == 0 {
        return None;
    }
    let target_w = ((w.min(320) / 2) * 2).max(2);
    let target_h = (((h.saturating_mul(target_w) / w) / 2) * 2).max(2);
    Some((target_w, target_h))
}

#[cfg(not(target_os = "android"))]
fn push_video_frame_to_window(
    window: &MainWindow,
    index: usize,
    post_id: &str,
    pixel_buffer: slint::SharedPixelBuffer<slint::Rgb8Pixel>,
) {
    let image = slint::Image::from_rgb8(pixel_buffer);
    let feed_posts = window.get_feed_posts();
    if let Some(mut post) = feed_posts.row_data(index) {
        if post.id.as_str() == post_id {
            post.media_image = image.clone();
            post.has_preview = true;
            feed_posts.set_row_data(index, post);
        }
    }
    let visible_posts = window.get_visible_feed_posts();
    for visible_index in 0..visible_posts.row_count() {
        if let Some(mut post) = visible_posts.row_data(visible_index) {
            if post.id.as_str() == post_id {
                post.media_image = image.clone();
                post.has_preview = true;
                visible_posts.set_row_data(visible_index, post);
                break;
            }
        }
    }
}

fn set_video_playing(window: &MainWindow, playing_post_id: Option<&str>) {
    for model in [window.get_feed_posts(), window.get_visible_feed_posts()] {
        for index in 0..model.row_count() {
            if let Some(mut post) = model.row_data(index) {
                let is_playing = playing_post_id == Some(post.id.as_str());
                if post.is_playing != is_playing {
                    post.is_playing = is_playing;
                    model.set_row_data(index, post);
                }
            }
        }
    }
}

#[cfg(not(target_os = "android"))]
fn video_position(manager: &VideoPlaybackManager) -> f64 {
    manager.position_seconds
        + manager
            .playback_started_at
            .map(|started_at| started_at.elapsed().as_secs_f64())
            .unwrap_or_default()
}

#[cfg(not(target_os = "android"))]
fn pause_inline_video(
    window: Weak<MainWindow>,
    manager: Arc<Mutex<VideoPlaybackManager>>,
    post_id: String,
) {
    let Ok(mut guard) = manager.lock() else {
        eprintln!("Could not pause video playback because the video player is unavailable.");
        return;
    };
    if guard.active_post_id.as_deref() != Some(post_id.as_str()) || guard.paused {
        return;
    }

    guard.position_seconds = video_position(&guard);
    guard.playback_started_at = None;
    guard.paused = true;
    guard.restart_requested = false;
    guard.stop_audio();
    guard.stop_video();
    drop(guard);

    if let Some(window) = window.upgrade() {
        set_video_playing(&window, None);
    }
}

#[cfg(not(target_os = "android"))]
fn seek_inline_video(manager: Arc<Mutex<VideoPlaybackManager>>, post_id: String, seconds: i32) {
    let Ok(mut guard) = manager.lock() else {
        eprintln!("Could not seek video playback because the video player is unavailable.");
        return;
    };
    if guard.active_post_id.as_deref() != Some(post_id.as_str()) {
        return;
    }

    guard.position_seconds = (video_position(&guard) + f64::from(seconds)).max(0.0);
    guard.playback_started_at = None;
    guard.restart_requested = !guard.paused;
    guard.stop_audio();
    guard.stop_video();
}

#[cfg(target_os = "android")]
fn play_inline_video(
    window: Weak<MainWindow>,
    _manager: Arc<Mutex<VideoPlaybackManager>>,
    _post_id: String,
) {
    if let Some(window) = window.upgrade() {
        window.set_media_status("Inline video playback is not available on Android yet.".into());
    }
}

#[cfg(not(target_os = "android"))]
fn play_inline_video(
    window: Weak<MainWindow>,
    manager: Arc<Mutex<VideoPlaybackManager>>,
    post_id: String,
) {
    let Some((index, raw_url)) = window.upgrade().and_then(|window| {
        let posts = window.get_feed_posts();
        (0..posts.row_count()).find_map(|index| {
            posts.row_data(index).and_then(|post| {
                (post.id.as_str() == post_id).then(|| (index, post.media_url.to_string()))
            })
        })
    }) else {
        return;
    };

    let (generation, is_resume) = {
        let Ok(mut guard) = manager.lock() else {
            eprintln!("Could not start video playback because the video player is unavailable.");
            return;
        };
        if guard.active_post_id.as_deref() == Some(post_id.as_str()) && guard.paused {
            guard.paused = false;
            guard.restart_requested = true;
            (guard.generation, true)
        } else {
            guard.stop_all();
            guard.active_post_id = Some(post_id.clone());
            (guard.generation, false)
        }
    };
    if let Some(window) = window.upgrade() {
        set_video_playing(&window, Some(&post_id));
    }
    if is_resume {
        return;
    }

    std::thread::spawn(move || {
        let is_active = || {
            manager
                .lock()
                .map(|guard| {
                    guard.generation == generation
                        && guard.active_post_id.as_deref() == Some(post_id.as_str())
                })
                .unwrap_or(false)
        };
        let cached_path = manager
            .lock()
            .ok()
            .and_then(|guard| guard.cached_paths.get(&post_id).cloned())
            .filter(|path| path.exists());
        let cached_path = match cached_path {
            Some(path) => path,
            None => match download_media_to_cache(&raw_url, "video") {
                Ok(path) => {
                    let Ok(mut guard) = manager.lock() else {
                        return;
                    };
                    if guard.generation != generation {
                        return;
                    }
                    guard.cached_paths.insert(post_id.clone(), path.clone());
                    path
                }
                Err(error) => {
                    eprintln!("Could not download the video for playback: {error}");
                    report_video_playback_error(window, manager, generation, error);
                    return;
                }
            },
        };
        if !is_active() {
            return;
        }
        let Some((width, height)) = probe_video_dimensions(&cached_path) else {
            report_video_playback_error(
                window,
                manager,
                generation,
                "Could not read the video. Check that FFmpeg is installed.".into(),
            );
            return;
        };

        let scale_arg = format!("scale={width}:{height}");
        loop {
            if !is_active() {
                return;
            }

            let start_at = {
                let Ok(mut guard) = manager.lock() else {
                    eprintln!("Could not read video playback state.");
                    return;
                };
                if guard.generation != generation
                    || guard.active_post_id.as_deref() != Some(post_id.as_str())
                {
                    return;
                }
                if guard.paused {
                    drop(guard);
                    std::thread::sleep(Duration::from_millis(100));
                    continue;
                }
                guard.restart_requested = false;
                guard.position_seconds
            };
            let seek_arg = format!("{start_at:.3}");

            match std::process::Command::new("ffplay")
                .args([
                    "-nodisp",
                    "-autoexit",
                    "-loglevel",
                    "quiet",
                    "-ss",
                    &seek_arg,
                ])
                .arg(&cached_path)
                .stdout(std::process::Stdio::null())
                .stderr(std::process::Stdio::null())
                .spawn()
            {
                Ok(child) => {
                    let mut child = Some(child);
                    if let Ok(mut guard) = manager.lock() {
                        if guard.generation == generation
                            && guard.active_post_id.as_deref() == Some(post_id.as_str())
                            && !guard.paused
                            && !guard.restart_requested
                        {
                            guard.active_audio = child.take().map(|child| (post_id.clone(), child));
                        }
                    }
                    if let Some(mut child) = child {
                        let _ = child.kill();
                        let _ = child.wait();
                    }
                }
                Err(error) => eprintln!("Could not start video audio playback: {error}"),
            }

            let can_start_video = manager
                .lock()
                .map(|guard| {
                    guard.generation == generation
                        && guard.active_post_id.as_deref() == Some(post_id.as_str())
                        && !guard.paused
                        && !guard.restart_requested
                })
                .unwrap_or(false);
            if !can_start_video {
                stop_video_playback(&manager, generation);
                continue;
            }

            let mut child = match std::process::Command::new("ffmpeg")
                .args(["-re", "-ss", &seek_arg, "-i"])
                .arg(&cached_path)
                .args([
                    "-an", "-vf", &scale_arg, "-r", "10", "-f", "rawvideo", "-pix_fmt", "rgb24",
                    "-",
                ])
                .stdout(std::process::Stdio::piped())
                .stderr(std::process::Stdio::null())
                .spawn()
            {
                Ok(child) => child,
                Err(error) => {
                    eprintln!("Could not start inline video playback: {error}");
                    stop_video_playback(&manager, generation);
                    report_video_playback_error(
                        window,
                        manager,
                        generation,
                        "Could not start video playback. Check that FFmpeg is installed.".into(),
                    );
                    return;
                }
            };
            let Some(mut stdout) = child.stdout.take() else {
                let _ = child.kill();
                let _ = child.wait();
                stop_video_playback(&manager, generation);
                report_video_playback_error(
                    window,
                    manager,
                    generation,
                    "Could not read video frames from FFmpeg.".into(),
                );
                return;
            };
            let mut child = Some(child);
            if let Ok(mut guard) = manager.lock() {
                if guard.generation == generation
                    && guard.active_post_id.as_deref() == Some(post_id.as_str())
                    && !guard.paused
                    && !guard.restart_requested
                {
                    guard.position_seconds = start_at;
                    guard.playback_started_at = Some(Instant::now());
                    guard.active_video = child.take();
                }
            }
            if let Some(mut child) = child {
                let _ = child.kill();
                let _ = child.wait();
                stop_video_playback(&manager, generation);
                continue;
            }

            let frame_len = (width as usize) * (height as usize) * 3;
            let mut buffer = vec![0u8; frame_len];
            while is_active() && stdout.read_exact(&mut buffer).is_ok() {
                let pixel_buffer = slint::SharedPixelBuffer::<slint::Rgb8Pixel>::clone_from_slice(
                    &buffer, width, height,
                );
                let window_for_frame = window.clone();
                let post_id_for_frame = post_id.clone();
                if slint::invoke_from_event_loop(move || {
                    if let Some(window) = window_for_frame.upgrade() {
                        push_video_frame_to_window(
                            &window,
                            index,
                            &post_id_for_frame,
                            pixel_buffer,
                        );
                    }
                })
                .is_err()
                {
                    break;
                }
            }

            let should_restart = {
                let Ok(mut guard) = manager.lock() else {
                    return;
                };
                if guard.generation != generation
                    || guard.active_post_id.as_deref() != Some(post_id.as_str())
                {
                    return;
                }
                guard.stop_video();
                guard.stop_audio();
                guard.playback_started_at = None;
                if guard.restart_requested || guard.paused {
                    guard.restart_requested = false;
                    true
                } else {
                    guard.active_post_id = None;
                    false
                }
            };
            if should_restart {
                continue;
            }
            break;
        }
        finish_video_playback(window, manager, generation);
    });
}

#[cfg(not(target_os = "android"))]
fn stop_video_playback(manager: &Arc<Mutex<VideoPlaybackManager>>, generation: u64) {
    if let Ok(mut guard) = manager.lock() {
        if guard.generation == generation {
            guard.stop_audio();
            guard.stop_video();
        }
    }
}

#[cfg(not(target_os = "android"))]
fn report_video_playback_error(
    window: Weak<MainWindow>,
    manager: Arc<Mutex<VideoPlaybackManager>>,
    generation: u64,
    message: String,
) {
    let _ = slint::invoke_from_event_loop(move || {
        let is_current = match manager.lock() {
            Ok(mut guard) if guard.generation == generation => {
                guard.stop_audio();
                guard.stop_video();
                guard.active_post_id = None;
                guard.playback_started_at = None;
                guard.paused = false;
                guard.restart_requested = false;
                true
            }
            Ok(_) => false,
            Err(error) => {
                eprintln!("Could not clear failed video playback state: {error}");
                false
            }
        };
        if is_current {
            if let Some(window) = window.upgrade() {
                set_video_playing(&window, None);
                window.set_media_status(message.into());
            }
        }
    });
}

fn finish_video_playback(
    window: Weak<MainWindow>,
    manager: Arc<Mutex<VideoPlaybackManager>>,
    generation: u64,
) {
    let _ = slint::invoke_from_event_loop(move || {
        let is_current = manager
            .lock()
            .map(|guard| guard.generation == generation)
            .unwrap_or(false);
        if is_current {
            if let Some(window) = window.upgrade() {
                set_video_playing(&window, None);
            }
        }
    });
}

fn load_avatar_previews(window: Weak<MainWindow>, avatar_urls: Vec<String>) {
    let mut seen = std::collections::HashSet::new();
    let avatar_urls = avatar_urls
        .into_iter()
        .filter(|url| !url.is_empty() && seen.insert(url.clone()))
        .take(MAX_AVATAR_PREVIEWS)
        .collect::<Vec<_>>();
    if avatar_urls.is_empty() {
        return;
    }

    std::thread::spawn(move || {
        for url in avatar_urls {
            let result = download_inline_avatar(&url);
            let window_for_update = window.clone();
            let url_for_update = url.clone();
            let dispatch_result = slint::invoke_from_event_loop(move || {
                let Some(window) = window_for_update.upgrade() else {
                    return;
                };
                let image = match result {
                    Ok((bytes, extension)) => {
                        match slint::Image::load_from_data(&bytes, Some(&extension)) {
                            Ok(image) => image,
                            Err(error) => {
                                eprintln!("Could not decode the profile picture: {error}");
                                return;
                            }
                        }
                    }
                    Err(error) => {
                        eprintln!("{error}");
                        return;
                    }
                };
                if window.get_viewer_avatar_url().as_str() == url_for_update {
                    window.set_viewer_avatar_image(image.clone());
                    window.set_viewer_has_avatar(true);
                }
                if window.get_profile_avatar_url().as_str() == url_for_update {
                    window.set_profile_avatar_image(image.clone());
                    window.set_profile_has_avatar(true);
                }
                if window.get_selected_message_peer_avatar_url().as_str() == url_for_update {
                    window.set_selected_message_peer_avatar_image(image.clone());
                    window.set_selected_message_peer_has_avatar(true);
                }

                let feed_posts = window.get_feed_posts();
                let mut feed_updated = false;
                for index in 0..feed_posts.row_count() {
                    if let Some(mut post) = feed_posts.row_data(index) {
                        if post.author_avatar_url.as_str() == url_for_update {
                            post.author_avatar_image = image.clone();
                            post.has_author_avatar = true;
                            feed_posts.set_row_data(index, post);
                            feed_updated = true;
                        }
                    }
                }
                if feed_updated {
                    refresh_visible_feed(&window);
                }

                let profiles = window.get_profiles();
                for index in 0..profiles.row_count() {
                    if let Some(mut profile) = profiles.row_data(index) {
                        if profile.avatar_url.as_str() == url_for_update {
                            profile.avatar_image = image.clone();
                            profile.has_avatar = true;
                            profiles.set_row_data(index, profile);
                        }
                    }
                }

                let search_profiles = window.get_search_profiles();
                for index in 0..search_profiles.row_count() {
                    if let Some(mut profile) = search_profiles.row_data(index) {
                        if profile.avatar_url.as_str() == url_for_update {
                            profile.avatar_image = image.clone();
                            profile.has_avatar = true;
                            search_profiles.set_row_data(index, profile);
                        }
                    }
                }

                let suggested_profiles = window.get_suggested_profiles();
                for index in 0..suggested_profiles.row_count() {
                    if let Some(mut profile) = suggested_profiles.row_data(index) {
                        if profile.avatar_url.as_str() == url_for_update {
                            profile.avatar_image = image.clone();
                            profile.has_avatar = true;
                            suggested_profiles.set_row_data(index, profile);
                        }
                    }
                }

                let conversations = window.get_message_conversations();
                for index in 0..conversations.row_count() {
                    if let Some(mut conversation) = conversations.row_data(index) {
                        if conversation.avatar_url.as_str() == url_for_update {
                            conversation.avatar_image = image.clone();
                            conversation.has_avatar = true;
                            conversations.set_row_data(index, conversation);
                        }
                    }
                }

                let messages = window.get_conversation_messages();
                for index in 0..messages.row_count() {
                    if let Some(mut message) = messages.row_data(index) {
                        if message.sender_avatar_url.as_str() == url_for_update {
                            message.sender_avatar_image = image.clone();
                            message.has_sender_avatar = true;
                            messages.set_row_data(index, message);
                        }
                    }
                }

                let comments = window.get_post_comments();
                for index in 0..comments.row_count() {
                    if let Some(mut comment) = comments.row_data(index) {
                        if comment.avatar_url.as_str() == url_for_update {
                            comment.avatar_image = image.clone();
                            comment.has_avatar = true;
                            comments.set_row_data(index, comment);
                        }
                    }
                }
            });
            if let Err(error) = dispatch_result {
                eprintln!("Could not update a profile picture: {error}");
                return;
            }
        }
    });
}

fn run_app(platform_app: PlatformAppHandle) -> Result<(), slint::PlatformError> {
    load_local_environment();
    let window = MainWindow::new()?;
    window.set_supabase_configured(is_supabase_configured());
    let weak_window = window.as_weak();
    let session_state = Arc::new(Mutex::new(None));
    let session_path = match auth_session_path() {
        Ok(path) => Some(path),
        Err(error) => {
            window.set_media_status(error.into());
            None
        }
    };
    let session_path = Arc::new(session_path);
    let message_poll_state = Arc::new(Mutex::new(MessagePollState::default()));
    let video_manager = Arc::new(Mutex::new(VideoPlaybackManager::default()));
    refresh_update_status(weak_window.clone());
    start_message_polling(
        weak_window.clone(),
        session_state.clone(),
        message_poll_state.clone(),
    );
    if let Some(path) = session_path.as_deref() {
        let path = path.to_path_buf();
        let weak_window = weak_window.clone();
        let session_state = session_state.clone();
        let session_path = session_path.clone();
        let video_manager = video_manager.clone();
        std::thread::spawn(move || {
            let result = load_saved_auth_session(&path)
                .and_then(|saved| saved.map(restore_auth_session).transpose());
            let dispatch_result = slint::invoke_from_event_loop(move || {
                if let Some(window) = weak_window.upgrade() {
                    match result {
                        Ok(Some(feed)) => {
                            let session = show_signed_in_feed(&window, feed, &video_manager);
                            if let Err(error) =
                                store_auth_session(&session_state, session, session_path.as_deref())
                            {
                                window.set_media_status(error.into());
                            }
                        }
                        Ok(None) => {}
                        Err(error) => {
                            eprintln!("Could not restore the saved sign-in: {error}");
                            window.set_media_status(
                                "Could not restore your saved sign-in. Please sign in again."
                                    .into(),
                            );
                        }
                    }
                }
            });
            if let Err(error) = dispatch_result {
                eprintln!("Could not update the restored sign-in: {error}");
            }
        });
    }
    window.on_open_auth({
        let weak_window = weak_window.clone();
        move || {
            if let Some(window) = weak_window.upgrade() {
                clear_auth_form(&window);
                window.set_show_auth(true);
            }
        }
    });
    window.on_close_auth({
        let weak_window = weak_window.clone();
        move || {
            if let Some(window) = weak_window.upgrade() {
                clear_auth_form(&window);
                window.set_show_auth(false);
            }
        }
    });
    window.on_open_release({
        let platform_app = platform_app.clone();
        move |url| {
            if let Err(error) = open_external_url(&platform_app, url.as_str()) {
                eprintln!("{error}");
            }
        }
    });
    window.on_play_video({
        let weak_window = weak_window.clone();
        let video_manager = video_manager.clone();
        move |post_id| {
            play_inline_video(
                weak_window.clone(),
                video_manager.clone(),
                post_id.to_string(),
            );
        }
    });
    #[cfg(not(target_os = "android"))]
    window.on_pause_video({
        let weak_window = weak_window.clone();
        let video_manager = video_manager.clone();
        move |post_id| {
            pause_inline_video(
                weak_window.clone(),
                video_manager.clone(),
                post_id.to_string(),
            );
        }
    });
    #[cfg(not(target_os = "android"))]
    window.on_seek_video({
        let video_manager = video_manager.clone();
        move |post_id, seconds| {
            seek_inline_video(video_manager.clone(), post_id.to_string(), seconds);
        }
    });
    window.on_open_media({
        let weak_window = weak_window.clone();
        let platform_app = platform_app.clone();
        move |url, media_type| {
            if let Some(window) = weak_window.upgrade() {
                window.set_media_status("Opening media…".into());
            }
            let weak_window = weak_window.clone();
            let platform_app = platform_app.clone();
            std::thread::spawn(move || {
                let result = open_external_media(&platform_app, url.as_str(), media_type.as_str());
                let _ = slint::invoke_from_event_loop(move || {
                    if let Some(window) = weak_window.upgrade() {
                        match result {
                            Ok(()) => window.set_media_status(
                                "Opened using your default media application.".into(),
                            ),
                            Err(error) => window.set_media_status(error.into()),
                        }
                    }
                });
            });
        }
    });
    window.on_select_tab({
        let weak_window = weak_window.clone();
        move |tab| {
            if let Some(window) = weak_window.upgrade() {
                window.set_active_tab(tab);
                window.set_selected_tag_filter("".into());
                refresh_visible_feed(&window);
            }
        }
    });
    window.on_search_changed({
        let weak_window = weak_window.clone();
        move |_| {
            if let Some(window) = weak_window.upgrade() {
                refresh_visible_feed(&window);
            }
        }
    });
    window.on_select_tag({
        let weak_window = weak_window.clone();
        move |_| {
            if let Some(window) = weak_window.upgrade() {
                refresh_visible_feed(&window);
            }
        }
    });
    window.on_toggle_reaction({
        let weak_window = weak_window.clone();
        let session_state = session_state.clone();
        move |post_id, reaction_type, enabled| {
            let post_id = post_id.to_string();
            let reaction_type = reaction_type.to_string();
            if let Some(window) = weak_window.upgrade() {
                window.set_media_status("".into());
            }
            let weak_window = weak_window.clone();
            let session_state = session_state.clone();
            std::thread::spawn(move || {
                let result = get_auth_session(&session_state).and_then(|session| {
                    toggle_post_reaction(&session, &post_id, &reaction_type, enabled)
                });
                let dispatch_result = slint::invoke_from_event_loop(move || {
                    if let Some(window) = weak_window.upgrade() {
                        match result {
                            Ok(()) => {
                                update_post_reaction(&window, &post_id, &reaction_type, enabled)
                            }
                            Err(error) => window.set_media_status(error.into()),
                        }
                    }
                });
                if let Err(error) = dispatch_result {
                    eprintln!("Could not update the post reaction: {error}");
                }
            });
        }
    });
    window.on_open_comments({
        let weak_window = weak_window.clone();
        let session_state = session_state.clone();
        move |post_id| {
            let post_id = post_id.to_string();
            if let Some(window) = weak_window.upgrade() {
                let posts = window.get_feed_posts();
                let matching_post = (0..posts.row_count())
                    .filter_map(|index| posts.row_data(index))
                    .find(|post| post.id == post_id);
                let author = matching_post
                    .as_ref()
                    .map(|post| {
                        if post.handle.is_empty() {
                            post.author.to_string()
                        } else {
                            format!("{}  @{}", post.author, post.handle)
                        }
                    })
                    .unwrap_or_default();
                window.set_comments_post_id(post_id.clone().into());
                window.set_comments_post_author(author.into());
                if let Some(post) = matching_post {
                    window.set_comments_post_author_avatar_image(post.author_avatar_image);
                    window.set_comments_post_author_has_avatar(post.has_author_avatar);
                } else {
                    window.set_comments_post_author_avatar_image(slint::Image::default());
                    window.set_comments_post_author_has_avatar(false);
                }
                window.set_comments_draft("".into());
                window.set_comments_error("".into());
                window.set_comments_loading(true);
                window.set_show_comments(true);
            }
            let weak_window = weak_window.clone();
            let session_state = session_state.clone();
            std::thread::spawn(move || {
                let result = get_auth_session(&session_state)
                    .and_then(|session| load_post_comments(&session, &post_id));
                let dispatch_result = slint::invoke_from_event_loop(move || {
                    if let Some(window) = weak_window.upgrade() {
                        window.set_comments_loading(false);
                        match result {
                            Ok(comments) => {
                                set_post_comments(&window, comments);
                                window.set_comments_error("".into());
                            }
                            Err(error) => window.set_comments_error(error.into()),
                        }
                    }
                });
                if let Err(error) = dispatch_result {
                    eprintln!("Could not update the comments: {error}");
                }
            });
        }
    });
    window.on_post_comment({
        let weak_window = weak_window.clone();
        let session_state = session_state.clone();
        move |post_id, content| {
            let post_id = post_id.to_string();
            let content = content.to_string();
            if let Some(window) = weak_window.upgrade() {
                window.set_comments_sending(true);
                window.set_comments_error("".into());
            }
            let weak_window = weak_window.clone();
            let session_state = session_state.clone();
            std::thread::spawn(move || {
                let result = get_auth_session(&session_state).and_then(|session| {
                    create_post_comment(&session, &post_id, &content)?;
                    load_post_comments(&session, &post_id)
                });
                let dispatch_result = slint::invoke_from_event_loop(move || {
                    if let Some(window) = weak_window.upgrade() {
                        window.set_comments_sending(false);
                        match result {
                            Ok(comments) => {
                                set_post_comments(&window, comments);
                                window.set_comments_draft("".into());
                                window.set_comments_error("".into());
                                increment_post_comment_count(&window, &post_id);
                            }
                            Err(error) => window.set_comments_error(error.into()),
                        }
                    }
                });
                if let Err(error) = dispatch_result {
                    eprintln!("Could not post a comment: {error}");
                }
            });
        }
    });
    window.on_open_profile({
        let weak_window = weak_window.clone();
        move |profile_id| {
            if let Some(window) = weak_window.upgrade() {
                let profile_id = if profile_id.is_empty() {
                    window.get_viewer_id().to_string()
                } else {
                    profile_id.to_string()
                };
                let profile = if profile_id == window.get_viewer_id().as_str() {
                    Some(CommunityProfileData {
                        id: profile_id,
                        name: window.get_viewer_name().to_string(),
                        handle: window.get_viewer_handle().to_string(),
                        bio: window.get_viewer_bio().to_string(),
                        kasi: window.get_viewer_kasi().to_string(),
                        country: window.get_viewer_country().to_string(),
                        avatar_url: window.get_viewer_avatar_url().to_string(),
                        followers_count: window.get_viewer_followers_count().max(0) as u64,
                        following_count: window.get_viewer_following_count().max(0) as u64,
                        posts_count: window.get_viewer_posts_count().max(0) as u64,
                    })
                } else {
                    let profiles = window.get_profiles();
                    (0..profiles.row_count())
                        .filter_map(|index| profiles.row_data(index))
                        .find(|profile| profile.id == profile_id)
                        .map(community_profile_from_slint)
                };
                if let Some(profile) = profile {
                    show_profile(&window, profile);
                } else {
                    window.set_media_status("This profile is not available.".into());
                }
            }
        }
    });
    window.on_open_about({
        let weak_window = weak_window.clone();
        move || {
            if let Some(window) = weak_window.upgrade() {
                window.set_show_about(true);
            }
        }
    });
    window.on_open_messages({
        let weak_window = weak_window.clone();
        let session_state = session_state.clone();
        let message_poll_state = message_poll_state.clone();
        move || {
            if let Some(window) = weak_window.upgrade() {
                window.set_show_messages(true);
                window.set_composing_message(false);
                window.set_selected_message_peer_id("".into());
                window.set_selected_message_peer_name("".into());
                window.set_selected_message_peer_handle("".into());
                window.set_selected_message_peer_avatar_url("".into());
                window.set_selected_message_peer_avatar_image(slint::Image::default());
                window.set_selected_message_peer_has_avatar(false);
                window.set_message_recipient_handle("".into());
                window.set_message_draft("".into());
                if let Ok(mut state) = message_poll_state.lock() {
                    state.inbox_open = true;
                    state.peer_id = None;
                }
                refresh_message_inbox_async(window.as_weak(), session_state.clone());
            }
        }
    });
    window.on_close_messages({
        let message_poll_state = message_poll_state.clone();
        move || {
            if let Ok(mut state) = message_poll_state.lock() {
                state.inbox_open = false;
                state.peer_id = None;
            }
        }
    });
    window.on_refresh_messages({
        let weak_window = weak_window.clone();
        let session_state = session_state.clone();
        let message_poll_state = message_poll_state.clone();
        move || {
            if let Some(window) = weak_window.upgrade() {
                if let Ok(mut state) = message_poll_state.lock() {
                    state.peer_id = None;
                }
                refresh_message_inbox_async(window.as_weak(), session_state.clone());
            }
        }
    });
    window.on_open_conversation({
        let weak_window = weak_window.clone();
        let session_state = session_state.clone();
        let message_poll_state = message_poll_state.clone();
        move |peer_id| {
            if let Some(window) = weak_window.upgrade() {
                window.set_show_messages(true);
                if let Ok(mut state) = message_poll_state.lock() {
                    state.inbox_open = true;
                    state.peer_id = Some(peer_id.to_string());
                }
                open_message_conversation_async(
                    window.as_weak(),
                    session_state.clone(),
                    peer_id.to_string(),
                );
            }
        }
    });
    window.on_send_message({
        let weak_window = weak_window.clone();
        let session_state = session_state.clone();
        move |peer_id, content| {
            let peer_id = peer_id.to_string();
            let content = content.to_string();
            if let Some(window) = weak_window.upgrade() {
                window.set_message_sending(true);
                window.set_message_error("".into());
            }
            let weak_window = weak_window.clone();
            let session_state = session_state.clone();
            std::thread::spawn(move || {
                let result = get_auth_session(&session_state).and_then(|session| {
                    send_direct_message(&session, &peer_id, &content)?;
                    let (peer, messages) = load_message_conversation(&session, &peer_id)?;
                    let inbox = load_message_inbox(&session)?;
                    Ok((peer, messages, inbox))
                });
                let dispatch_result = slint::invoke_from_event_loop(move || {
                    if let Some(window) = weak_window.upgrade() {
                        window.set_message_sending(false);
                        match result {
                            Ok((peer, messages, inbox)) => {
                                window.set_selected_message_peer_id(peer.id.into());
                                window.set_selected_message_peer_name(peer.name.into());
                                window.set_selected_message_peer_handle(peer.handle.into());
                                window.set_selected_message_peer_avatar_url(
                                    peer.avatar_url.clone().into(),
                                );
                                window.set_selected_message_peer_avatar_image(
                                    slint::Image::default(),
                                );
                                window.set_selected_message_peer_has_avatar(false);
                                window.set_message_draft("".into());
                                set_conversation_messages(&window, messages);
                                set_message_inbox(&window, inbox);
                                window.set_message_error("".into());
                                load_avatar_previews(window.as_weak(), vec![peer.avatar_url]);
                            }
                            Err(error) => window.set_message_error(error.into()),
                        }
                    }
                });
                if let Err(error) = dispatch_result {
                    eprintln!("Could not update the sent message: {error}");
                }
            });
        }
    });
    window.on_start_message({
        let weak_window = weak_window.clone();
        let session_state = session_state.clone();
        move |handle, content| {
            let handle = handle.to_string();
            let content = content.to_string();
            if let Some(window) = weak_window.upgrade() {
                window.set_message_sending(true);
                window.set_message_error("".into());
            }
            let weak_window = weak_window.clone();
            let session_state = session_state.clone();
            std::thread::spawn(move || {
                let result = get_auth_session(&session_state).and_then(|session| {
                    let peer = find_profile_by_handle(&session, &handle)?;
                    send_direct_message(&session, &peer.id, &content)?;
                    let (_, messages) = load_message_conversation(&session, &peer.id)?;
                    let inbox = load_message_inbox(&session)?;
                    Ok((peer, messages, inbox))
                });
                let dispatch_result = slint::invoke_from_event_loop(move || {
                    if let Some(window) = weak_window.upgrade() {
                        window.set_message_sending(false);
                        match result {
                            Ok((peer, messages, inbox)) => {
                                window.set_selected_message_peer_id(peer.id.into());
                                window.set_selected_message_peer_name(peer.name.into());
                                window.set_selected_message_peer_handle(peer.handle.into());
                                window.set_selected_message_peer_avatar_url(
                                    peer.avatar_url.clone().into(),
                                );
                                window.set_selected_message_peer_avatar_image(
                                    slint::Image::default(),
                                );
                                window.set_selected_message_peer_has_avatar(false);
                                window.set_composing_message(false);
                                window.set_message_recipient_handle("".into());
                                window.set_message_draft("".into());
                                set_conversation_messages(&window, messages);
                                set_message_inbox(&window, inbox);
                                window.set_message_error("".into());
                                load_avatar_previews(window.as_weak(), vec![peer.avatar_url]);
                            }
                            Err(error) => window.set_message_error(error.into()),
                        }
                    }
                });
                if let Err(error) = dispatch_result {
                    eprintln!("Could not start the conversation: {error}");
                }
            });
        }
    });
    window.on_publish_post({
        let weak_window = weak_window.clone();
        let session_state = session_state.clone();
        move |content| {
            let content = content.to_string();
            let (author, handle, avatar_url, kasi, country) =
                if let Some(window) = weak_window.upgrade() {
                    window.set_post_publishing(true);
                    window.set_post_error("".into());
                    (
                        window.get_viewer_name().to_string(),
                        window.get_viewer_handle().to_string(),
                        window.get_viewer_avatar_url().to_string(),
                        window.get_viewer_kasi().to_string(),
                        window.get_viewer_country().to_string(),
                    )
                } else {
                    return;
                };
            let weak_window = weak_window.clone();
            let session_state = session_state.clone();
            std::thread::spawn(move || {
                let result = get_auth_session(&session_state).and_then(|session| {
                    create_text_post(
                        &session,
                        &content,
                        &author,
                        &handle,
                        &avatar_url,
                        &kasi,
                        &country,
                    )
                });
                let dispatch_result = slint::invoke_from_event_loop(move || {
                    if let Some(window) = weak_window.upgrade() {
                        window.set_post_publishing(false);
                        match result {
                            Ok(post) => {
                                let mut posts = {
                                    let model = window.get_feed_posts();
                                    (0..model.row_count())
                                        .filter_map(|index| model.row_data(index))
                                        .collect::<Vec<_>>()
                                };
                                let avatar_url = post.author_avatar_url.clone();
                                posts.insert(0, slint_feed_post(post));
                                window.set_feed_posts(ModelRc::new(VecModel::from(posts.clone())));
                                window.set_trending_topics(ModelRc::new(VecModel::from(
                                    trending_topics(
                                        &posts
                                            .iter()
                                            .map(|post| FeedPostData {
                                                id: post.id.to_string(),
                                                author_id: post.author_id.to_string(),
                                                author: post.author.to_string(),
                                                handle: post.handle.to_string(),
                                                author_location: post.author_location.to_string(),
                                                content: post.content.to_string(),
                                                hashtags: (0..post.hashtags.row_count())
                                                    .filter_map(|index| {
                                                        post.hashtags.row_data(index)
                                                    })
                                                    .map(|hashtag| hashtag.to_string())
                                                    .collect(),
                                                engagement_score: post.engagement_score,
                                                search_text: post.search_text.to_string(),
                                                media_label: post.media_label.to_string(),
                                                media_url: post.media_url.to_string(),
                                                media_type: post.media_type.to_string(),
                                                author_avatar_url: post
                                                    .author_avatar_url
                                                    .to_string(),
                                                sharp_count: post.sharp_count.max(0) as u64,
                                                boza_count: post.boza_count.max(0) as u64,
                                                heart_count: post.heart_count.max(0) as u64,
                                                comments_count: post.comments_count.max(0) as u64,
                                                views_count: post.views_count.max(0) as u64,
                                                has_boza: post.has_boza,
                                                has_heart: post.has_heart,
                                            })
                                            .collect::<Vec<_>>(),
                                    ),
                                )));
                                window.set_viewer_posts_count(
                                    window.get_viewer_posts_count().saturating_add(1),
                                );
                                window.set_show_post_composer(false);
                                window.set_post_content("".into());
                                window.set_post_error("".into());
                                window.set_media_status("Post published.".into());
                                refresh_visible_feed(&window);
                                load_avatar_previews(window.as_weak(), vec![avatar_url]);
                            }
                            Err(error) => window.set_post_error(error.into()),
                        }
                    }
                });
                if let Err(error) = dispatch_result {
                    eprintln!("Could not update the published post: {error}");
                }
            });
        }
    });
    window.on_submit_auth({
        let weak_window = weak_window.clone();
        let session_state = session_state.clone();
        let session_path = session_path.clone();
        let video_manager = video_manager.clone();
        move |mode, email, password, display_name, country, kasi, date_of_birth, accepted_terms| {
            let mode = mode.to_string();
            let email = email.to_string();
            let password = password.to_string();
            let display_name = display_name.to_string();
            let country = country.to_string();
            let kasi = kasi.to_string();
            let date_of_birth = date_of_birth.to_string();

            let validation = match mode.as_str() {
                "SIGN_UP" => validate_auth_credentials(&email, &password).and_then(|()| {
                    validate_signup_details(&display_name, &kasi, &date_of_birth, accepted_terms)
                }),
                "SIGN_IN" => validate_auth_credentials(&email, &password),
                _ => Err("Choose Sign Up or Sign In.".into()),
            };
            if let Err(error) = validation {
                if let Some(window) = weak_window.upgrade() {
                    window.set_auth_error(error.into());
                    window.set_auth_info("".into());
                }
                return;
            }
            if let Some(window) = weak_window.upgrade() {
                window.set_auth_error("".into());
                window.set_auth_info("".into());
                window.set_auth_loading(true);
            }
            let weak_window = weak_window.clone();
            let session_state = session_state.clone();
            let session_path = session_path.clone();
            let video_manager = video_manager.clone();
            std::thread::spawn(move || {
                let result = if mode == "SIGN_UP" {
                    sign_up_or_require_confirmation(
                        &email,
                        &password,
                        &display_name,
                        &country,
                        &kasi,
                        &date_of_birth,
                        accepted_terms,
                    )
                } else {
                    sign_in_and_load_feed(&email, &password).map(AuthFlowResult::SignedIn)
                };
                let dispatch_result = slint::invoke_from_event_loop(move || {
                    if let Some(window) = weak_window.upgrade() {
                        window.set_auth_loading(false);
                        match result {
                            Ok(AuthFlowResult::SignedIn(feed)) => {
                                let session = show_signed_in_feed(&window, feed, &video_manager);
                                if let Err(error) = store_auth_session(
                                    &session_state,
                                    session,
                                    session_path.as_deref(),
                                ) {
                                    window.set_media_status(error.into());
                                }
                            }
                            Ok(AuthFlowResult::EmailConfirmationRequired(message)) => {
                                window.set_requires_email_confirmation(true);
                                window.set_auth_password("".into());
                                window.set_auth_info(message.into());
                            }
                            Err(error) => {
                                window.set_auth_error(error.into());
                            }
                        }
                    }
                });
                if let Err(error) = dispatch_result {
                    eprintln!("Could not update the authentication screen: {error}");
                }
            });
        }
    });
    window.on_verify_auth({
        let weak_window = weak_window.clone();
        let session_state = session_state.clone();
        let session_path = session_path.clone();
        let video_manager = video_manager.clone();
        move |email, token| {
            if let Some(window) = weak_window.upgrade() {
                window.set_auth_error("".into());
                window.set_auth_info("".into());
                window.set_auth_loading(true);
            }
            let weak_window = weak_window.clone();
            let session_state = session_state.clone();
            let session_path = session_path.clone();
            let video_manager = video_manager.clone();
            let email = email.to_string();
            let token = token.to_string();
            std::thread::spawn(move || {
                let result = verify_signup_confirmation(&email, &token);
                let dispatch_result = slint::invoke_from_event_loop(move || {
                    if let Some(window) = weak_window.upgrade() {
                        window.set_auth_loading(false);
                        match result {
                            Ok(feed) => {
                                let session = show_signed_in_feed(&window, feed, &video_manager);
                                if let Err(error) = store_auth_session(
                                    &session_state,
                                    session,
                                    session_path.as_deref(),
                                ) {
                                    window.set_media_status(error.into());
                                }
                            }
                            Err(error) => window.set_auth_error(error.into()),
                        }
                    }
                });
                if let Err(error) = dispatch_result {
                    eprintln!("Could not update the verification screen: {error}");
                }
            });
        }
    });
    window.on_logout({
        let weak_window = weak_window.clone();
        let session_state = session_state.clone();
        let session_path = session_path.clone();
        let message_poll_state = message_poll_state.clone();
        let video_manager = video_manager.clone();
        move || {
            if let Some(window) = weak_window.upgrade() {
                if let Ok(mut guard) = video_manager.lock() {
                    guard.stop_all();
                }
                if let Ok(mut state) = session_state.lock() {
                    *state = None;
                }
                if let Ok(mut state) = message_poll_state.lock() {
                    state.inbox_open = false;
                    state.peer_id = None;
                }
                if let Err(error) = remove_saved_auth_session(session_path.as_deref()) {
                    window.set_media_status(error.into());
                } else {
                    window.set_media_status("".into());
                }
                window.set_signed_in(false);
                window.set_show_app(false);
                window.set_show_messages(false);
                window.set_viewer_id("".into());
                window.set_viewer_name("".into());
                window.set_viewer_handle("".into());
                window.set_feed_posts(ModelRc::new(VecModel::from(Vec::new())));
                window.set_visible_feed_posts(ModelRc::new(VecModel::from(Vec::new())));
                window.set_profiles(ModelRc::new(VecModel::from(Vec::new())));
                window.set_suggested_profiles(ModelRc::new(VecModel::from(Vec::new())));
                window.set_trending_topics(ModelRc::new(VecModel::from(Vec::new())));
            }
        }
    });
    window.on_resend_auth({
        let weak_window = weak_window.clone();
        move |email| {
            let email = email.to_string();
            if let Some(window) = weak_window.upgrade() {
                window.set_auth_error("".into());
                window.set_auth_info("".into());
                window.set_auth_resending(true);
            }
            let weak_window = weak_window.clone();
            std::thread::spawn(move || {
                let result = resend_signup_confirmation(&email);
                let dispatch_result = slint::invoke_from_event_loop(move || {
                    if let Some(window) = weak_window.upgrade() {
                        window.set_auth_resending(false);
                        match result {
                            Ok(()) => {
                                window.set_auth_confirmation_code("".into());
                                window.set_auth_info(
                                    "A new confirmation code was requested. Check your inbox and spam folder.".into(),
                                );
                            }
                            Err(error) => window.set_auth_error(error.into()),
                        }
                    }
                });
                if let Err(error) = dispatch_result {
                    eprintln!("Could not update the confirmation screen: {error}");
                }
            });
        }
    });

    window.run()
}

#[cfg(not(target_os = "android"))]
pub fn run() -> Result<(), slint::PlatformError> {
    run_app(PlatformAppHandle)
}

#[cfg(target_os = "android")]
#[unsafe(no_mangle)]
fn android_main(app: slint::android::AndroidApp) -> Result<(), slint::PlatformError> {
    slint::android::init(app.clone())
        .map_err(|error| slint::PlatformError::from(error.to_string()))?;
    run_app(app)
}
