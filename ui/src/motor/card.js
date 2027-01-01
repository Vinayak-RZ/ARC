/** The picture a student puts on their status: their time, and where to try it. 1080 x 1920. */
export async function card(seconds, link) {
  const canvas = Object.assign(document.createElement("canvas"), { width: 1080, height: 1920 });
  const g = canvas.getContext("2d");
  if (!g) return null;
  await document.fonts?.load("700 100px Geist").catch(() => {});
  const text = (words, y, size, colour = "#ffffff") => {
    g.fillStyle = colour;
    g.font = `700 ${size}px Geist, system-ui, sans-serif`;
    // Shrink a line that would run off the card, such as a long web address.
    const wide = g.measureText(words).width;
    if (wide > 920) g.font = `700 ${Math.floor((size * 920) / wide)}px Geist, system-ui, sans-serif`;
    g.fillText(words, 80, y);
  };
  g.fillStyle = "#2f7340";
  g.fillRect(0, 0, 1080, 1920);
  text("Arc", 160, 72);
  text("I started", 520, 140);
  text("the motor in", 670, 140);
  text(`${seconds} s`, 1100, 380, "#ffe27a");
  text("Can you beat that?", 1500, 96);
  text(link.replace(/^https?:\/\//, ""), 1780, 48);
  const blob = await new Promise((done) => canvas.toBlob(done, "image/png"));
  return blob && new File([blob], "arc-motor.png", { type: "image/png" });
}
