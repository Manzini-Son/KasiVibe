use std::{collections::HashMap, fs, path::Path};

fn load_env_local(path: &Path) -> HashMap<String, String> {
    let mut values = HashMap::new();
    let Ok(contents) = fs::read_to_string(path) else {
        return values;
    };
    for line in contents.lines() {
        let line = line.trim();
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        let Some((key, raw_value)) = line.split_once('=') else {
            continue;
        };
        let key = key.trim();
        let value = raw_value
            .trim()
            .trim_matches(|character| character == '"' || character == '\'')
            .trim();
        if !key.is_empty() && !value.is_empty() {
            values.insert(key.to_owned(), value.to_owned());
        }
    }
    values
}

fn main() {
    let env_local_path = Path::new("../../.env.local");
    println!("cargo:rerun-if-changed={}", env_local_path.display());
    let local_env = load_env_local(env_local_path);

    for variable in [
        "EXPO_PUBLIC_SUPABASE_URL",
        "EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
        "EXPO_PUBLIC_SUPABASE_ANON_KEY",
        "EXPO_PUBLIC_R2_PUBLIC_BASE_URL",
        "EXPO_PUBLIC_R2_MEDIA_API_URL",
    ] {
        println!("cargo:rerun-if-env-changed={variable}");
        let from_env = std::env::var(variable)
            .ok()
            .map(|value| {
                value
                    .trim()
                    .trim_matches(|character| character == '"' || character == '\'')
                    .trim()
                    .to_owned()
            })
            .filter(|value| !value.is_empty());
        if let Some(value) = from_env.or_else(|| local_env.get(variable).cloned()) {
            println!("cargo:rustc-env={variable}={value}");
        }
    }
    slint_build::compile("ui/main.slint").expect("failed to compile Slint UI");
}
