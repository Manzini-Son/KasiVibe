fn main() {
    for variable in [
        "EXPO_PUBLIC_SUPABASE_URL",
        "EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
        "EXPO_PUBLIC_SUPABASE_ANON_KEY",
        "EXPO_PUBLIC_R2_PUBLIC_BASE_URL",
        "EXPO_PUBLIC_R2_MEDIA_API_URL",
    ] {
        println!("cargo:rerun-if-env-changed={variable}");
    }
    slint_build::compile("ui/main.slint").expect("failed to compile Slint UI");
}
