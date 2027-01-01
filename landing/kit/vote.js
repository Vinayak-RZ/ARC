// A small bar for asking people which version they like best. Set LAUNCH.vote in launch.js.
(() => {
  const v = window.LAUNCH && window.LAUNCH.vote;
  if (!v || !v.on) return;

  // On the page with all four, mix the order so each gets the same chance of being opened first.
  const grid = document.querySelector(".grid:has(> a[href='d.html'])");
  if (grid) {
    for (let i = grid.children.length - 1; i > 0; i--) grid.append(grid.children[Math.floor(Math.random() * (i + 1))]);
    return;
  }

  const id = (location.pathname.match(/([defg])(\.html)?$/) || [])[1];
  if (!id) return;
  const bar = document.createElement("aside");
  bar.className = "votebar";
  bar.setAttribute("aria-label", "Vote for a version");
  const text = document.createElement("span");
  text.textContent = v.url ? `Version ${id.toUpperCase()}` : `Like this one? Vote "${id.toUpperCase()}" where you got this link`;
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
  const close = document.createElement("button");
  close.type = "button";
  close.textContent = "\u00d7";
  close.setAttribute("aria-label", "Close");
  bar.append(close);
  document.body.append(bar);

  // Room under the footer, so the last links can always be scrolled clear of the bar.
  document.body.style.paddingBottom = "140px";
  let closed = false;
  close.onclick = () => {
    closed = bar.hidden = true;
    document.body.style.paddingBottom = "";
  };

  // Stay out of the way of the first screen and its controls.
  const show = () => { bar.hidden = closed || scrollY < innerHeight * 0.6; };
  addEventListener("scroll", show, { passive: true });
  show();
})();
