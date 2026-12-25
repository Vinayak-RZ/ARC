fn main() {
    // Listing the command makes it need an explicit permission (capabilities/main.json).
    tauri_build::try_build(
        tauri_build::Attributes::new()
            .app_manifest(tauri_build::AppManifest::new().commands(&["pick_folder"])),
    )
    .expect("tauri build");
}
