// A bot that plays Цасан гүйлт, for tests and the DEV "show answer" autoplay only.
// KEEP IN SYNC with new-year-user/src/components/games/snowrun/bot.ts.
// Each frame it looks ahead with copies of the simulation and picks the first input that
// survives the next obstacle; past `stopAtMm` it stops playing and crashes.
import {
  DUCK,
  DUCK_UP,
  JUMP,
  JUMP_UP,
  OBSTACLES,
  RUNNER,
  RunSim,
  type InputEvent,
  type Obstacle,
} from './snowrun-sim';

const LOOK = 90;

function copy(sim: RunSim, course: readonly Obstacle[]) {
  return Object.assign(new RunSim(course), sim);
}

/**
 * Runs a copy with only the planned inputs; true if it gets past `untilMm` (or the
 * look-ahead) without a crash
 */
function survives(
  sim: RunSim,
  course: readonly Obstacle[],
  plan: { code: number; at: number }[],
  untilMm = Infinity,
) {
  const s = copy(sim, course);
  const start = s.frame;
  while (!s.over && s.frame - start < LOOK && s.mm < untilMm) {
    for (const p of plan) if (p.at === s.frame - start) s.input(p.code);
    s.step();
  }
  return !s.crashed;
}

/** The end of the obstacle ahead, with any that follow too close to land between them */
function clusterEnd(course: readonly Obstacle[], mm: number) {
  const i = course.findIndex((o) => o.x + OBSTACLES[o.kind].w > mm);
  if (i < 0) return Infinity;
  let end = course[i].x + OBSTACLES[course[i].kind].w;
  for (
    let j = i + 1;
    j < course.length && course[j].x < end + RUNNER.w * 3;
    j++
  )
    end = Math.max(end, course[j].x + OBSTACLES[course[j].kind].w);
  return end + RUNNER.w;
}

export class SnowRunBot {
  private pending: { code: number; frame: number }[] = [];
  constructor(
    private readonly course: readonly Obstacle[],
    private readonly stopAtMm = Infinity,
  ) {}

  /** The inputs to give before the next step */
  decide(sim: RunSim): number[] {
    const out: number[] = [];
    this.pending = this.pending.filter((p) => {
      if (p.frame <= sim.frame) out.push(p.code);
      return p.frame > sim.frame;
    });
    if (out.length || this.pending.length || sim.mm >= this.stopAtMm)
      return out;
    if (!sim.grounded) return out;
    if (survives(sim, this.course, [])) {
      if (
        sim.duckHeld &&
        survives(sim, this.course, [{ code: DUCK_UP, at: 0 }])
      )
        out.push(DUCK_UP);
      return out;
    }
    // Duck under a high drone, holding until it's past
    const ahead = this.course.find((o) => o.x + OBSTACLES[o.kind].w > sim.mm);
    if (ahead?.kind === 'droneHigh') {
      if (!sim.duckHeld) out.push(DUCK);
      return out;
    }
    // The shortest jump that clears it: waiting a frame may still work, so only jump
    // when waiting would crash
    // (a jump while still ducking drops straight back: let go of duck first)
    const unduck = sim.duckHeld ? [{ code: DUCK_UP, at: 0 }] : [];
    for (let hold = 0; hold <= 16; hold++) {
      const plan = [
        ...unduck,
        { code: JUMP, at: 0 },
        { code: JUMP_UP, at: hold + 1 },
      ];
      if (survives(sim, this.course, plan, clusterEnd(this.course, sim.mm))) {
        if (sim.duckHeld) out.push(DUCK_UP);
        out.push(JUMP);
        this.pending.push({ code: JUMP_UP, frame: sim.frame + hold + 1 });
        return out;
      }
    }
    return out;
  }

  /** Plays a whole run; returns its recorded inputs and distance */
  play(): { events: InputEvent[]; mm: number; frames: number } {
    const sim = new RunSim(this.course);
    const events: InputEvent[] = [];
    while (!sim.over && sim.frame < 20_000) {
      for (const code of this.decide(sim)) {
        events.push([sim.frame, code]);
        sim.input(code);
      }
      sim.step();
    }
    return { events, mm: sim.mm, frames: sim.frame };
  }
}
