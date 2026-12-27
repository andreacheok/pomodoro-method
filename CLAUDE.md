# Pomodoro timer

A calm, white, minimal pomodoro site with one playful 3D object. Vite, React, TypeScript and Three.js.

- Design: https://www.figma.com/design/V98jVCcjzx8tr9BGtQtVaE/Untitled?node-id=0-1 (the orange circles are placeholders)
- Look: naturalselection.so (white, crisp, lots of space). Font: Kaisei Tokumin.
- Motion: jrhu.me (soft fades and blurs) and ashtonsun.com/work (small springy reactions). Save the big bounces for tomatoes and cards landing.
- Run `npm run dev`. Before committing, run `npm run lint` and `npm run build`.

## Built: the tomato timer

- `src/components/TomatoTimer.tsx` handles clicking, dragging, hover and the buttons.
- `src/hooks/usePomodoro.ts` holds the time and the focus/break rounds. Lengths are in `LENGTHS`.
- `src/scene/TomatoScene.ts` holds colours, metal, camera angle, tilt and bounce.
- `src/scene/tomatoShape.ts` holds the shape of the tomato, leaves and dial numbers.
- `src/scene/studio.ts` holds the lights reflected in the metal. `groundShadow.ts` draws the drop shadow.

Click starts or pauses. Dragging the dial left fast-forwards, right adds time (up to 60 minutes). The time sits behind the tomato on purpose. The next round waits for a click. The tomato drops in on load, rocks gently while waiting, tick-tocks while running, holds still when paused, and turns towards the cursor.

The metal is light, bright brushed stainless steel with upright bands of reflection and dark printed numbers, lit by a lamp from the top left. The divots are shallow. `FINISHES` in `TomatoScene.ts` also has a muted red. Leaves and stem are thick, sculpted and look cast in one piece with the body. Andrea wants it realistic like a real steel kitchen timer, and never static or seen straight on.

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
