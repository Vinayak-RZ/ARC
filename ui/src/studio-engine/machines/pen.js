/**
 * A pen recorder: the last `seconds` of a value as a line 480 wide. Call it once a picture with the time since the last one, the height
 * of the pen, and the path to draw on, or null while nobody can see it. Once the line is flat it leaves the page alone.
 */
export function createPen(seconds) {
  let points = null, clock = 0, busy = seconds, drawn = -1;
  return (dt, y, path) => {
    points ||= [[-seconds, y]];
    clock += dt;
    if (Math.abs(points.at(-1)[1] - y) > 0.01) busy = clock + seconds;
    if (clock > busy && drawn >= busy) { points = [[clock - seconds, y], [clock, y]]; return; }
    points.push([clock, y]);
    while (points.length > 1 && points[1][0] < clock - seconds) points.shift();
    if (!path) return;
    drawn = clock;
    const skip = Math.max(1, Math.floor(points.length / 240));
    path.setAttribute("d", points.filter((_, i) => i % skip === 0 || i === points.length - 1).map(([t, h], i) => `${i ? "L" : "M"}${(480 * (1 - Math.min(seconds, clock - t) / seconds)).toFixed(1)} ${h.toFixed(1)}`).join(""));
  };
}
