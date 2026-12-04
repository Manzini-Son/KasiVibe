use reqwest::{Url, blocking::Client};
use serde::Deserialize;
use slint::{ComponentHandle, ModelRc, VecModel, Weak};
use std::{
    fs::{self, OpenOptions},
    io::{Read, Write},
    path::{Path, PathBuf},
    time::{Duration, SystemTime, UNIX_EPOCH},
};

slint::include_modules!();

const RELEASE_REPOSITORY: &str = "Manzini-Son/KasiVibe";
const MAX_MEDIA_BYTES: u64 = 50 * 1024 * 1024;
const MAX_INLINE_IMAGE_BYTES: u64 = 10 * 1024 * 1024;
const MAX_INLINE_PREVIEWS: usize = 12;

fn bundled_public_setting(name: &str) -> Option<&'static str> {
    match name {
        "EXPO_PUBLIC_SUPABASE_URL" => option_env!("EXPO_PUBLIC_SUPABASE_URL"),
        "EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY" => {
            option_env!("EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY")
        }
        "EXPO_PUBLIC_SUPABASE_ANON_KEY" => option_env!("EXPO_PUBLIC_SUPABASE_ANON_KEY"),
        "EXPO_PUBLIC_R2_PUBLIC_BASE_URL" => option_env!("EXPO_PUBLIC_R2_PUBLIC_BASE_URL"),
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
    user: AuthenticatedUser,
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
}

#[derive(Deserialize)]
struct Post {
    author_id: String,
    #[serde(default)]
    content: String,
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
struct BlockedUser {
    blocked_id: String,
}

struct FeedData {
    viewer_name: String,
    posts: Vec<FeedPostData>,
    suggested_profiles: Vec<SuggestedProfile>,
    trending_topics: Vec<TrendingTopic>,
}

struct FeedPostData {
    author: String,
    handle: String,
    content: String,
    media_label: String,
    media_url: String,
    media_type: String,
    media_image: Option<(Vec<u8>, String)>,
    counts: String,
}

#[derive(Debug, PartialEq, Eq)]
enum UpdateCheck {
    Current,
    Available { version: String, url: String },
    Failed(String),
}

fn required_setting(primary: &str, fallback: Option<&str>, label: &str) -> Result<String, String> {
    std::env::var(primary)
        .ok()
        .or_else(|| bundled_public_setting(primary).map(str::to_owned))
        .or_else(|| {
            fallback.and_then(|name| {
                std::env::var(name)
                    .ok()
                    .or_else(|| bundled_public_setting(name).map(str::to_owned))
            })
        })
        .filter(|value| !value.trim().is_empty())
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

fn sign_in_and_load_feed(email: &str, password: &str) -> Result<FeedData, String> {
    let supabase_url = required_setting("EXPO_PUBLIC_SUPABASE_URL", None, "Supabase URL")?
        .trim_end_matches('/')
        .to_string();
    let publishable_key = required_setting(
        "EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
        Some("EXPO_PUBLIC_SUPABASE_ANON_KEY"),
        "Supabase publishable key",
    )?;
    let client = Client::builder()
        .timeout(Duration::from_secs(20))
        .build()
        .map_err(|error| format!("Could not initialize Supabase client: {error}"))?;

    let auth_response = client
        .post(format!("{supabase_url}/auth/v1/token?grant_type=password"))
        .header("apikey", &publishable_key)
        .json(&serde_json::json!({
            "email": email.trim(),
            "password": password,
        }))
        .send()
        .map_err(|error| format!("Could not connect to Supabase Auth: {error}"))?
        .error_for_status()
        .map_err(|error| format!("Sign-in failed: {error}"))?
        .json::<AuthResponse>()
        .map_err(|error| format!("Could not read the sign-in response: {error}"))?;

    let auth = format!("Bearer {}", auth_response.access_token);
    let headers = |builder: reqwest::blocking::RequestBuilder| {
        builder
            .header("apikey", &publishable_key)
            .header("Authorization", &auth)
    };

    let profiles = headers(client.get(format!("{supabase_url}/rest/v1/profiles")))
        .query(&[("select", "id,display_name,handle"), ("limit", "500")])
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
            SuggestedProfile {
                name: name.into(),
                handle: profile.handle.as_deref().unwrap_or("").into(),
                initial: initial.into(),
            }
        })
        .collect::<Vec<_>>();
    suggested_profiles.sort_by(|left, right| left.name.cmp(&right.name));
    suggested_profiles.truncate(4);

    let posts = headers(client.get(format!("{supabase_url}/rest/v1/posts")))
        .query(&[
            ("select", "author_id,content,media_type,media_url,sharp_count,boza_count,heart_count,comments_count,views_count"),
            ("order", "created_at.desc"),
            ("limit", "100"),
        ])
        .send()
        .map_err(|error| format!("Could not load the feed: {error}"))?
        .error_for_status()
        .map_err(|error| format!("Could not load the feed: {error}"))?
        .json::<Vec<Post>>()
        .map_err(|error| format!("Could not read the feed: {error}"))?;

    let mut inline_preview_count = 0;
    let feed_posts: Vec<FeedPostData> = posts
        .into_iter()
        .filter_map(|post| {
            let profile = profiles.get(&post.author_id)?;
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
            let mut media_label = media_label.to_string();
            let media_image = if media_type == "image" && inline_preview_count < MAX_INLINE_PREVIEWS
            {
                inline_preview_count += 1;
                match download_inline_image(media_url) {
                    Ok(image) => Some(image),
                    Err(error) => {
                        media_label = error;
                        None
                    }
                }
            } else {
                None
            };
            if media_type == "image" && media_image.is_none() && media_label == "Image attachment" {
                media_label = "Tap to open image".into();
            }
            Some(FeedPostData {
                author: profile
                    .display_name
                    .as_deref()
                    .unwrap_or("KasiVibe member")
                    .to_string(),
                handle: profile.handle.as_deref().unwrap_or("").to_string(),
                content: post.content,
                media_label,
                media_url: media_url.to_string(),
                media_type: media_type.to_string(),
                media_image,
                counts: format!(
                    "Sharp {}   Boza {}   Hearts {}   Comments {}   Views {}",
                    post.sharp_count,
                    post.boza_count,
                    post.heart_count,
                    post.comments_count,
                    post.views_count
                ),
            })
        })
        .collect();

    let viewer = profiles.get(&auth_response.user.id);
    let viewer_name = viewer
        .and_then(|profile| profile.display_name.as_deref())
        .unwrap_or("KasiVibe member")
        .to_string();
    let trending_topics = trending_topics(&feed_posts);

    Ok(FeedData {
        viewer_name,
        posts: feed_posts,
        suggested_profiles,
        trending_topics,
    })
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
    let media_url = trusted_media_url(raw_url)?;
    let client = Client::builder()
        .timeout(Duration::from_secs(20))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|error| format!("Could not initialize the image preview: {error}"))?;
    let response = client
        .get(media_url.clone())
        .send()
        .map_err(|error| format!("Could not load the image preview: {error}"))?;
    if !response.status().is_success() {
        return Err(format!(
            "Could not load the image preview: server returned HTTP {}.",
            response.status()
        ));
    }
    if response
        .content_length()
        .is_some_and(|length| length > MAX_INLINE_IMAGE_BYTES)
    {
        return Err("Image preview exceeds the 10 MB limit.".into());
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
        .take(MAX_INLINE_IMAGE_BYTES + 1)
        .read_to_end(&mut bytes)
        .map_err(|error| format!("Could not read the image preview: {error}"))?;
    if bytes.len() as u64 > MAX_INLINE_IMAGE_BYTES {
        return Err("Image preview exceeds the 10 MB limit.".into());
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

fn download_and_open_media(raw_url: &str, media_type: &str) -> Result<(), String> {
    if !matches!(media_type, "video" | "image") {
        return Err("This media type cannot be opened externally.".into());
    }
    let media_url = trusted_media_url(raw_url)?;
    let client = Client::builder()
        .timeout(Duration::from_secs(60))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|error| format!("Could not initialize the media download: {error}"))?;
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

    let mut bytes = Vec::new();
    response
        .take(MAX_MEDIA_BYTES + 1)
        .read_to_end(&mut bytes)
        .map_err(|error| format!("Could not read the downloaded media: {error}"))?;
    if bytes.len() as u64 > MAX_MEDIA_BYTES {
        return Err("Media exceeds the 50 MB download limit.".into());
    }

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
    if let Err(error) = file.write_all(&bytes) {
        let _ = fs::remove_file(&path);
        return Err(format!("Could not save the downloaded media: {error}"));
    }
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
        for word in post.content.split_whitespace() {
            let Some(tag) = word.strip_prefix('#') else {
                continue;
            };
            let tag = tag.trim_matches(|character: char| {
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
            author: "Member".into(),
            handle: "member".into(),
            content: "#Hip_Hop #comedy #hip_hop, #COMEDY!".into(),
            media_label: "".into(),
            media_url: "".into(),
            media_type: "".into(),
            media_image: None,
            counts: "".into(),
        }];

        let topics = trending_topics(&posts);

        assert_eq!(topics.len(), 2);
        assert_eq!(topics[0].tag, "comedy");
        assert_eq!(topics[0].count, "2 posts");
        assert_eq!(topics[1].tag, "hip_hop");
        assert_eq!(topics[1].count, "2 posts");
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
}

fn refresh_update_status(window: Weak<MainWindow>) {
    std::thread::spawn(move || {
        let result = check_for_update();
        let _ = slint::invoke_from_event_loop(move || {
            if let Some(window) = window.upgrade() {
                match result {
                    UpdateCheck::Current => {
                        window.set_update_status("KasiVibe is up to date.".into());
                        window.set_update_link("".into());
                    }
                    UpdateCheck::Available { version, url } => {
                        window.set_update_status(
                            format!("Version {version} is available. Review the release before installing it.").into(),
                        );
                        window.set_update_link(url.into());
                    }
                    UpdateCheck::Failed(message) => {
                        window.set_update_status(message.into());
                        window.set_update_link("".into());
                    }
                }
                window.set_update_check_complete(true);
            }
        });
    });
}

fn run_app(platform_app: PlatformAppHandle) -> Result<(), slint::PlatformError> {
    load_local_environment();
    let window = MainWindow::new()?;
    let weak_window = window.as_weak();
    refresh_update_status(weak_window.clone());

    window.on_check_again({
        let weak_window = weak_window.clone();
        move || {
            if let Some(window) = weak_window.upgrade() {
                window.set_update_check_complete(false);
                window.set_update_status("Checking GitHub Releases…".into());
                refresh_update_status(weak_window.clone());
            }
        }
    });
    window.on_continue_offline({
        let weak_window = weak_window.clone();
        move || {
            if let Some(window) = weak_window.upgrade() {
                window.set_show_app(true);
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
    window.on_sign_in({
        let weak_window = weak_window.clone();
        move |email, password| {
            if let Some(window) = weak_window.upgrade() {
                window.set_auth_status("Signing in and loading your feed…".into());
            }
            let weak_window = weak_window.clone();
            std::thread::spawn(move || {
                let result = sign_in_and_load_feed(email.as_str(), password.as_str());
                let _ = slint::invoke_from_event_loop(move || {
                    if let Some(window) = weak_window.upgrade() {
                        match result {
                            Ok(feed) => {
                                window.set_viewer_name(feed.viewer_name.into());
                                let posts = feed.posts.into_iter().map(|post| {
                                    let (media_image, has_preview, media_label) =
                                        match post.media_image {
                                            Some((bytes, extension)) => {
                                                match slint::Image::load_from_data(
                                                    &bytes,
                                                    Some(&extension),
                                                ) {
                                                    Ok(image) => (image, true, post.media_label),
                                                    Err(error) => (
                                                        slint::Image::default(),
                                                        false,
                                                        format!(
                                                            "Could not decode the image preview: {error}"
                                                        ),
                                                    ),
                                                }
                                            }
                                            None => (
                                                slint::Image::default(),
                                                false,
                                                post.media_label,
                                            ),
                                        };
                                    FeedPost {
                                        author: post.author.into(),
                                        handle: post.handle.into(),
                                        content: post.content.into(),
                                        media_label: media_label.into(),
                                        media_url: post.media_url.into(),
                                        media_type: post.media_type.into(),
                                        media_image,
                                        has_preview,
                                        counts: post.counts.into(),
                                    }
                                }).collect::<Vec<_>>();
                                window.set_feed_posts(ModelRc::new(VecModel::from(posts)));
                                window.set_suggested_profiles(ModelRc::new(VecModel::from(
                                    feed.suggested_profiles,
                                )));
                                window.set_trending_topics(ModelRc::new(VecModel::from(
                                    feed.trending_topics,
                                )));
                                window.set_auth_status("Signed in.".into());
                                window.set_signed_in(true);
                            }
                            Err(error) => {
                                window.set_auth_status(error.into());
                            }
                        }
                    }
                });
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
