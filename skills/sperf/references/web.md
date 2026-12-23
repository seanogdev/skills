# Web and reactive UI

Read this file for code that runs in a browser. It adds to `signals.md` and `measurement.md`.

## Measure

- **Throttle to the users' devices.** Set CPU and network throttling, and record it with the number, along with the viewport and device pixel ratio.
- **Use the project's budget.** If it has none, use the Core Web Vitals "good" lines at p75: LCP 2.5 s, INP 200 ms, CLS 0.1.

## Split the metric

- **INP** is input delay + processing + presentation delay. Input delay means the main thread was busy with other work. Processing means the event handlers are slow. Presentation delay means the render and layout after the handlers are heavy. Fix the phase the trace names.
- **LCP** is time to first byte + resource load delay + resource load duration + render delay. Load delay and render delay should be near zero, so when one of them is large, that phase holds the bug.

## Signals

### Rendering and layout

- **A heavy component that unmounts and mounts again on each toggle.** → Keep it alive or hide it, if its memory cost is acceptable and it pauses its effects while hidden.
- **A long list rendered in full.** → Try `content-visibility: auto` first. If the list is still slow when you measure it, render only the visible rows. Keep find in page, focus, and the ARIA set size working.

### Reactivity

These apply to any reactive framework: Vue, React, Svelte, Solid, signals.

- **Reactive state that only a callback reads.** Each write triggers renders that show nothing new. → Keep it in a plain variable that the render does not track.
- **One derived value that recomputes independent steps together.** → Split it, so each part reruns only when its own input changes.
- **A subscription to a continuous value where a threshold is enough.** A component reads the scroll position to compute `isScrolled`. → Derive the boolean once, and subscribe to the boolean.
- **A fast-changing value in shared reactive state.** Pointer position, scroll offset, or a timer makes every subscriber render on each frame. → Keep it local, and publish only the values the UI shows.
- **Deep reactivity on large data that is replaced, not mutated.** → Use shallow reactivity.
- **A new object or function made during render and passed as a prop, key, or dependency.** It never compares equal, so the child renders each time. A cache or memo key built from an inline object never hits for the same reason. → Hoist it, or key by a stable primitive. A key built with `JSON.stringify` on each render can cost more than it saves.

### Data loading

- **The `Promise.all` barrier.** Step C waits for A and B when it needs only A. → Chain C on A alone.
