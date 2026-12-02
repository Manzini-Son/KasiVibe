use reqwest::blocking::Client;
use serde::Deserialize;
use slint::{ComponentHandle, ModelRc, VecModel, Weak};
use std::time::Duration;

slint::include_modules!();

const RELEASE_REPOSITORY: &str = "Manzini-Son/KasiVibe";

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
    posts: Vec<FeedPost>,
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
        .or_else(|| fallback.and_then(|name| std::env::var(name).ok()))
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

    let feed_posts = posts
        .into_iter()
        .filter_map(|post| {
            let profile = profiles.get(&post.author_id)?;
            let media_label = match (post.media_type.as_deref(), post.media_url.as_deref()) {
                (Some("video"), Some(url)) => {
                    format!("Video attached; native playback is not implemented yet: {url}")
                }
                (Some("image"), Some(url)) => format!("Image attachment: {url}"),
                _ => String::new(),
            };
            Some(FeedPost {
                author: profile
                    .display_name
                    .as_deref()
                    .unwrap_or("KasiVibe member")
                    .into(),
                handle: profile.handle.as_deref().unwrap_or("").into(),
                content: post.content.into(),
                media_label: media_label.into(),
                counts: format!(
                    "Sharp {}   Boza {}   Hearts {}   Comments {}   Views {}",
                    post.sharp_count,
                    post.boza_count,
                    post.heart_count,
                    post.comments_count,
                    post.views_count
                )
                .into(),
            })
        })
        .collect();

    let viewer = profiles.get(&auth_response.user.id);
    let viewer_name = viewer
        .and_then(|profile| profile.display_name.as_deref())
        .unwrap_or("KasiVibe member")
        .to_string();

    Ok(FeedData {
        viewer_name,
        posts: feed_posts,
    })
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

fn main() -> Result<(), slint::PlatformError> {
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
    window.on_open_release(|url| {
        if let Err(error) = open::that(url.as_str()) {
            eprintln!("Could not open release page: {error}");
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
                                window.set_feed_posts(ModelRc::new(VecModel::from(feed.posts)));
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
