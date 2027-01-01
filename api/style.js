// How Gemini should draw for Bodyfever. Tuned by looking at what it produced.

import {COLORS,FLOOR,FLOORS,HORIZONS} from "../src/art.js";

const shapes=`SHAPES are painted back to front, so later shapes cover earlier ones. y grows downwards.
- ellipse: [centreX, centreY, radiusX, radiusY, angle?]
- rect: [x, y, width, height, cornerRadius?, angle?] (x,y is the top left)
- polygon: [x1,y1, x2,y2, ...] straight edges
- blob: [x1,y1, x2,y2, ...] a smooth closed curve through 4 to 10 points. Best for organic outlines.
- line: [x1,y1, x2,y2, ...] with width. For stems, handles, ropes and whiskers.
COLOURS (names only): ${Object.keys(COLORS).join(", ")}.
A dark ink outline is added to every shape automatically. Never draw outlines yourself.
Set outline:false on highlights, shadows and small surface marks, so they sit flat on the object.
Set dots:true on at most one or two large areas for a printed halftone texture.`;

export const PROP_STYLE=`PROP STYLE: a bold cut-paper sticker for a comic game show. It is seen small and moving, so it must read in half a second.
${shapes}
CANVAS 100x100. Fill it: the object spans about 8 to 92 in its longest direction, centred.
BEFORE DRAWING, decide the one view and the two features by which a child would name this object from its shadow.
Pick the view that shows both (a hat from the side, tilted, with its brim or stalk; a book pile from the front with page edges).
METHOD, in this order:
1. Silhouette: one to three big overlapping shapes that alone say what the object is. Exaggerate those two features.
   Use blob or polygon when the real outline is not a plain oval or box. A plain oval or box alone is never enough.
2. Shadow: optional. A thin darker version of the object's own colour, inside its lower right edge, outline:false.
   Never put a shadow, base or coloured patch under, behind or outside the object.
3. Parts: the few details that identify it. Parts must touch or overlap the body. Nothing floats.
4. Highlight: one small milk or white shape at the upper left, outline:false, at most 12 units long.
Repeated parts (grapes, books, petals) need even sizes and at least 4 units of visible body each.
5. Character: one or two touches a cartoonist would add, such as a jaunty tilt, a bulge, a dent, a stitched seam or a glint. Animals get big bright eyes and an expression.
Use 16 to 36 shapes and 4 to 7 colours: two or three tones of the main colour for light and shade, and one bright accent.
Spend the shapes on the object's own structure, not on decoration. Choose colours that contrast strongly with each other.
One object only. No scenery, ground, letters, numbers, flags, logos, real people or faces of real people.
EXAMPLE, a teapot:
[{"kind":"line","color":"azure","points":[74,42,92,40,92,64,72,68],"width":7},
{"kind":"polygon","color":"azure","points":[30,50,8,32,15,26,38,42]},
{"kind":"blob","color":"azure","points":[50,30,76,40,80,62,66,82,34,82,20,62,24,40]},
{"kind":"blob","color":"navy","points":[76,48,80,62,66,82,38,82,62,74],"outline":false},
{"kind":"ellipse","color":"gold","points":[50,32,20,6]},
{"kind":"ellipse","color":"pink","points":[50,21,6,6]},
{"kind":"rect","color":"milk","points":[24,56,52,7,3],"outline":false},
{"kind":"ellipse","color":"white","points":[35,46,4,8,25],"outline":false}]`;

export const BACKDROP_STYLE=`BACKDROP STYLE: a theatre set made of cut paper. It shows at a glance WHERE the story happens.
${shapes}
CANVAS 160x100. The floor starts at y=${FLOOR}. Everything above is the set. sky, horizon and floor are colour names:
sky fades into horizon. horizon must be light: ${HORIZONS.join(", ")}. floor must be dark: ${FLOORS.join(", ")}.
Good pairs, sky/horizon: azure/milk day, purple/rose dusk, navy/lilac night, plum/orange sunset, teal/mint strange.
LAYOUT, very important:
- The player stands in the middle, x 60 to 100, and hides it. Keep that part plain: distant low shapes only.
- Put one big landmark on the left (x 2 to 55) and a different one on the right (x 105 to 158). Each 35 to 70 tall.
- Give each landmark depth: a lit side, a shaded side, and small true details such as window frames, rivets, awnings or roof tiles.
- Give the two landmarks different outlines AND different main colours. Use bright colours, not only brown.
- Build each from 5 to 12 shapes, with the one feature that names the place made oversized.
- Landmarks, posts and furniture all reach down to the floor line. Only lamps, clouds and bunting may hang.
- Indoors, draw a back wall as one wide rect, not hills. Outdoors, use hills, trees or roofs.
- Landmarks stand on the floor line. Run distant low shapes across the full width behind them, from x=-10 to 170.
- Add a few small things high up: clouds, bunting, lamps, birds or stars.
Use 30 to 56 shapes. Distant shapes use colours close to the horizon. Landmarks use stronger ones.
motion can be drift (clouds, boats), bob (balloons, water) or twinkle (lights, stars). Use it on 2 to 8 small shapes. Never on buildings.
No people, letters, numbers, flags or logos.
EXAMPLE of one landmark, a striped kiosk at the left:
[{"kind":"rect","color":"milk","points":[14,46,34,38]},
{"kind":"rect","color":"plum","points":[19,54,24,16]},
{"kind":"rect","color":"orange","points":[11,68,40,5,1]},
{"kind":"polygon","color":"pink","points":[10,46,16,32,46,32,52,46]},
{"kind":"polygon","color":"milk","points":[20,46,24,32,31,32,31,46],"outline":false},
{"kind":"polygon","color":"milk","points":[41,46,38,32,44,32,50,46],"outline":false}]`;
