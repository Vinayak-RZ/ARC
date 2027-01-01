// Placeholders for the landing and download pages. Change them here once the app exists; all four versions read this file.
window.LAUNCH = {
  ready: false, // true once there is something to download
  version: "0.0.0", // placeholder
  date: "Release date", // placeholder
  // Asking which version is best: each page gets a small bar. url: a voting form, or "" to ask for a reply on the post.
  vote: { on: true, url: "" },
  repo: "https://github.com/Vinayak-RZ/ARC",
  systems: [
    { id: "windows", name: "Windows", file: "Arc-Setup.exe", size: "00 MB", needs: "Windows version", other: [{ name: "Portable", file: "Arc-portable.zip", size: "00 MB" }], link: "" },
    { id: "mac", name: "Mac", file: "Arc.dmg", size: "00 MB", needs: "macOS version", other: [{ name: "Apple chip", file: "Arc-arm64.dmg", size: "00 MB" }, { name: "Intel chip", file: "Arc-x64.dmg", size: "00 MB" }], link: "" },
    { id: "linux", name: "Linux", file: "Arc.AppImage", size: "00 MB", needs: "Distribution versions", other: [{ name: "Debian, Ubuntu", file: "arc.deb", size: "00 MB" }, { name: "Fedora", file: "arc.rpm", size: "00 MB" }], link: "" },
  ],
  steps: {
    windows: ["Open the file you downloaded.", "If Windows asks, choose More info, then Run anyway.", "Pick a folder and press Install.", "Open Arc from the Start menu."],
    mac: ["Open the file you downloaded.", "Drag Arc into Applications.", "The first time, right-click Arc and choose Open.", "Next time, open it like any other app."],
    linux: ["Open the file's properties and allow it to run.", "Double-click it to start Arc.", "Prefer a package? Install the .deb or .rpm instead.", "Open Arc from your app menu."],
  },
  help: [
    { q: "Windows says it protected my PC", a: "Windows shows this for new apps. Check that you downloaded Arc from this page, then choose More info and Run anyway." },
    { q: "Mac says Arc cannot be opened", a: "Right-click Arc in Applications and choose Open. You only do this once." },
    { q: "Nothing happens on Linux", a: "The file may not be allowed to run yet. Open its properties and turn on Run as a program." },
    { q: "Arc opens but the page stays empty", a: "Close Arc fully and open it again. If it stays empty, another program may be using the same port." },
    { q: "A circuit will not simulate", a: "Open Settings, then Engines. It shows which simulators Arc found and how to add one." },
    { q: "Something else", a: "Describe what you did and what you saw in an issue on GitHub. Your files stay on your computer." },
  ],
  features: [
    { id: "learn", name: "Learn by moving things", line: "44 short lessons. Drag something, see what happens, then find out why." },
    { id: "practise", name: "Practise without running out", line: "New numbers every time, and a hint about the slip you probably made." },
    { id: "solve", name: "Solve with your own numbers", line: "Type your values and see every step of the working." },
    { id: "studios", name: "Studios for real work", line: "Circuits, control, digital, signals, machines and power." },
    { id: "map", name: "The whole degree on one map", line: "53 topics, and what each one needs first." },
    { id: "local", name: "Yours, on your computer", line: "Free and open source. Your work stays with you." },
  ],
};
