// Frame timing: collects the gaps between frames and sums them up twice a second.
export function createMeter(every = 500) {
  let last = 0, time = 0, frames = 0, worst = 0;
  return {
    fps: 0, worst: 0, // of the last full stretch; worst is its longest gap in milliseconds
    // Takes the time stamp of a frame. True when there are new numbers to show.
    tick(ms) {
      const gap = ms - last, first = !last;
      last = ms;
      // The first frame has no gap, and a long one means the page was in the background.
      if (first || gap > 1000) { time = frames = worst = 0; return false; }
      time += gap; frames++; worst = Math.max(worst, gap);
      if (time < every) return false;
      this.fps = Math.round((1000 * frames) / time); this.worst = Math.round(worst);
      time = frames = worst = 0;
      return true;
    },
  };
}
