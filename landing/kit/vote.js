// A small bar for asking people which version they like best. Set LAUNCH.vote in launch.js.
(() => {
  const v = window.LAUNCH && window.LAUNCH.vote;
  if (!v || !v.on) return;
  const id = (location.pathname.match(/([defg])(\.html)?$/) || [])[1];
  if (!id) return;
  const bar = document.createElement("aside");
  bar.className = "votebar";
  bar.setAttribute("aria-label", "Vote for a version");
  const text = document.createElement("span");
  text.textContent = v.url ? `Version ${id.toUpperCase()}` : `Like this one? Reply "${id.toUpperCase()}" on the post`;
  bar.append(text);
  const add = (label, href) => {
    const a = document.createElement("a");
    a.textContent = label;
    a.href = href;
    bar.append(a);
    return a;
  };
  add("See all four", "index.html");
  if (v.url) add("Vote", v.url).className = "go";
  document.body.append(bar);

  // Stay out of the way of the first screen and its controls.
  const show = () => { bar.hidden = scrollY < innerHeight * 0.6; };
  addEventListener("scroll", show, { passive: true });
  show();
})();
