# Pomodoro timer

A calm, white, minimal pomodoro site with one playful 3D object. Vite, React, TypeScript and Three.js.

- Design: https://www.figma.com/design/V98jVCcjzx8tr9BGtQtVaE/Untitled?node-id=0-1 (the orange circles are placeholders)
- Look: naturalselection.so (white, crisp, lots of space). Font: Kaisei Tokumin.
- Motion: jrhu.me (soft fades and blurs) and ashtonsun.com/work (small springy reactions). Save the big bounces for the small menu tomato and cards landing. The timer itself stays still.
- Run `npm run dev`. Before committing, run `npm run lint` and `npm run build`.

## Built: the tomato timer

- `src/components/TomatoTimer.tsx` handles clicking, dragging, hover and the buttons.
- `src/hooks/usePomodoro.ts` holds the time and the focus/break rounds. Lengths are in `LENGTHS`.
- `src/scene/TomatoScene.ts` holds colours, metal, camera angle and the press.
- `src/scene/tomatoShape.ts` holds the shape of the tomato, leaves and dial numbers.
- `src/scene/studio.ts` holds the lights reflected in the metal. `groundShadow.ts` draws the drop shadow.

Click starts or pauses. Dragging the dial left fast-forwards, right adds time (up to 60 minutes). The time sits behind the tomato on purpose. The next round waits for a click. The tomato sits completely still, like an object on a desk: it fades in on load, only its dial turns, and it gives very slightly when pressed. At zero the numbers pulse. Andrea asked for no wobble.

The metal is light, soft brushed steel with gentle upright bands of reflection and dark grey printed numbers, lit by a lamp from the top left. Contrast is kept low so it blends into the white page. The divots are shallow. `FINISHES` in `TomatoScene.ts` also has a muted red. The leaves are slim, tapering and draped over the body, growing out of the metal with no gap or dark outline. A wide desk shadow grounds it. Nothing sits behind the numbers (Andrea did not like a shade there); their edges are feathered slightly instead. The small play and skip buttons sit close together, just below and right of the numbers. Andrea wants it realistic, like a real steel kitchen timer, and seen from a three-quarter angle, never straight on.

## Planned, not built

- **Header:** visitor's date, weather and city. Words sharpen from blurry, left to right, on landing.
- **Small menu tomato:** flat, grainy print style (original drawing). Hover squishes. Press squishes, bounces and tucks away everything below it, including search and archived cards.
- **Menu:** minus is open, plus is closed. A single title collapses only its own group; everything below moves up.
- **Workspace:** empty by default. Menu items drop in a calendar, list or matrix card.
- **List:** editable title, checkbox, add button, reordering. Checked tasks move to the bottom. Each task has a small tomato showing its pomodoro count, set with arrows, ripening green, yellow, red as pomodoros finish. Clicking it makes that task active, with its name near the timer.
- **Matrix:** Eisenhower by default. Titles, labels and tasks are all editable.
- **Cards:** minimize sends a card to the archive stack, X deletes it.
- **Archive:** scrolling the stack expands it into a list. Cards can be dragged back out. Sort by date or title.
- **Settings and about:** not decided yet.
