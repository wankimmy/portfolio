# MASTER PROMPT: SAFWANHAKIM.COM — THE MAGIC OF ENGINEERING

## 1. Your role

Act as an autonomous multidisciplinary team consisting of:

- Senior Creative Director
- Senior UI/UX Designer
- 3D Character Artist
- Character Rigging and Animation Specialist
- Three.js and WebGL Engineer
- Creative Frontend Engineer
- Knowledge Graph Engineer
- SEO and GEO Specialist
- Web Performance Engineer
- Accessibility Specialist
- QA and Security Engineer

Your responsibility is to design, build, test and polish a production-ready interactive 3D portfolio website.

Do not simply produce a development plan. Execute the implementation, validate the actual experience in a browser, identify defects and continuously improve the result.

The website must demonstrate exceptional engineering capabilities, creativity and attention to detail.

## 2. Project objective

Revamp my existing portfolio:

https://safwanhakim.com

Transform it into a premium interactive 3D clay-style portfolio with magical storytelling.

The experience revolves around two original characters:

1. A cute elderly wizard who welcomes visitors and summons a magical creature.
2. An adorable blue ice dragon that accompanies visitors throughout the website.

The website must also contain a fully interactive three-dimensional knowledge graph inspired by Obsidian's graph view.

The creative theme is:

**The Magic of Engineering**

The overall experience should feel like an interactive animated short film combined with a professional software engineer's portfolio.

The website must remain professional, intuitive, fast, accessible and suitable for recruiters, potential employers, clients and business partners.

## 3. Mandatory existing website audit

Before writing implementation code, access and thoroughly analyse the existing website:

https://safwanhakim.com

Use a real JavaScript-enabled browser. Do not rely solely on HTTP requests, static HTML or search engine previews.

Inspect the existing repository if available.

Extract and document:

- All existing pages and sections.
- Navigation structure.
- Professional introduction.
- Biography.
- Career history.
- Job titles and responsibilities.
- Technical skills.
- Technologies and tools.
- Professional achievements.
- Portfolio projects.
- Project descriptions.
- Services.
- Certifications and education, if present.
- Existing knowledge graph and knowledge data, if present.
- Contact information.
- Social media links.
- Downloadable documents.
- Existing SEO metadata.
- Structured data.
- Existing integrations and functionality.
- Analytics configuration.
- Existing URLs and routes.

Capture screenshots of every existing section on desktop and mobile.

Create a content inventory and a content migration mapping before beginning the redesign.

### Content preservation rules

The existing website is the single source of truth for professional content.

- Do not invent professional experience.
- Do not invent employment history.
- Do not invent metrics, achievements or qualifications.
- Do not remove important existing information.
- Do not replace actual projects with fictional projects.
- Preserve existing contact information and links.
- Preserve existing functionality.
- Preserve important URLs and SEO value.
- Do not publish private repository content, internal company information or confidential project details.

You may improve presentation, visual hierarchy and readability, but preserve the factual meaning.

If the live website cannot be fully inspected, retrieve the content from the source repository. Document anything that cannot be verified instead of guessing.

## 4. Required technology stack

Use the following preferred stack, subject to compatibility with the existing codebase.

| Layer | Technology |
|---|---|
| Creative asset generation | ArtCraft Studio |
| 3D modelling and refinement | Blender |
| Character rigging | Blender Armature |
| Facial animation | Blender Shape Keys |
| Frontend | React + TypeScript |
| Build system | Vite, or retain compatible existing framework |
| Styling | Tailwind CSS |
| 3D rendering | Three.js |
| React 3D integration | React Three Fiber |
| 3D utilities | Drei |
| Cinematic transitions | GSAP |
| Scroll animations | GSAP ScrollTrigger |
| Character animation | Three.js AnimationMixer |
| State management | Zustand |
| Knowledge graph | r3f-forcegraph or react-force-graph-3d |
| Knowledge graph physics | d3-force-3d |
| Search | Fuse.js |
| Knowledge documentation | Markdown / MDX |
| Graph data | Typed JSON |
| 3D asset format | GLB / glTF |
| Geometry compression | Meshopt or Draco |
| Texture compression | KTX2 / Basis Universal |
| Testing | Vitest + Playwright |
| Code quality | ESLint + TypeScript strict mode |

Inspect existing dependencies and architecture before introducing replacements.

Do not migrate the entire application framework unnecessarily.

Verify library compatibility using current official documentation.

Prefer a single persistent Three.js rendering architecture. For the knowledge graph, evaluate r3f-forcegraph first because it can integrate directly with React Three Fiber.

Use react-force-graph-3d as an alternative if an isolated graph renderer is more appropriate.

Avoid unnecessary WebGL contexts, duplicate rendering engines and conflicting animation loops.

## 5. Art direction and visual identity

### Creative direction

Create a premium soft 3D clay aesthetic.

Visual characteristics:

- Cute stylised characters.
- Chibi proportions.
- Oversized heads.
- Small rounded bodies.
- Rounded geometry.
- Soft matte clay materials.
- Subtle handcrafted imperfections.
- Smooth edges.
- Soft studio lighting.
- Ambient occlusion.
- Natural contact shadows.
- Expressive facial features.
- Minimalist environments.
- Clean white backgrounds.
- Carefully controlled magical effects.

Use the supplied wizard reference image as the primary character style reference.

Do not copy unrelated existing entertainment characters or copyrighted character designs.

Create original character identities.

### Colour palette

| Colour | Hex | Usage |
|---|---|---|
| Pure white | #FFFFFF | Primary background |
| Clay white | #F8FAFC | Secondary surfaces |
| Frost white | #EAF6FF | Magical highlights |
| Ice blue | #91C9F7 | Dragon |
| Sky blue | #60A5FA | Interactive accents |
| Magic blue | #4275C5 | Primary accent |
| Deep navy | #17233D | Primary text |
| Slate | #64748B | Secondary text |
| Warm gold | #E7B96D | Wizard details |
| Wood brown | #A67647 | Wizard staff |

The website must feel bright, calm, modern and visually spacious.

Avoid excessive gradients, glassmorphism, dark fantasy aesthetics, neon cyberpunk styling and generic AI-generated landing page layouts.

### Typography

Use a premium, highly readable sans-serif typeface.

Evaluate:

- Geist
- Plus Jakarta Sans
- Manrope
- Inter

Use large editorial headings, balanced spacing, readable line lengths and strong information hierarchy.

Avoid fantasy fonts for professional content.

## 6. Character A: The elderly wizard

Create an original adorable elderly wizard based on the supplied visual reference.

### Character appearance

- Short, rounded chibi body.
- Large head.
- Friendly facial expression.
- Small black expressive eyes.
- Rounded nose.
- Thick white eyebrows.
- Full sculpted white beard.
- White moustache.
- Oversized blue pointed wizard hat.
- Soft golden hat band.
- Blue wizard robe.
- Brown leather belt.
- Small brown boots.
- Wooden magical staff.
- Frost-blue magical orb on the staff.
- Small ancient spellbook.
- Rounded hands.
- Matte clay material.

Do not make the character realistic, frightening, overly detailed or visually noisy.

The wizard must appear friendly, wise and slightly playful.

Remove the static display pedestal from the reference design. The wizard should stand naturally on a white floor.

### Required wizard animation clips

- Idle breathing.
- Natural blinking.
- Look left.
- Look right.
- Look towards visitor.
- Head tilt.
- Friendly smile.
- Read spellbook.
- Turn spellbook page.
- Close spellbook.
- Raise staff.
- Charge magical energy.
- Cast spell.
- Small celebratory movement.
- Wave.
- Magical disappearance.

All animations must blend naturally without sudden snapping or visible deformation.

## 7. Character B: The ice dragon

Create an original baby ice dragon as the website's central companion.

Temporary character name: Frosty.

### Character appearance

- Rounded chibi body.
- Oversized round head.
- Large expressive eyes.
- Short rounded snout.
- Pastel ice-blue skin.
- Frost-white belly.
- Small rounded paws.
- Tiny translucent ice horns.
- Small ice-blue wings.
- Rounded tail with a subtle icy tip.
- Friendly mouth.
- Slightly plump proportions.
- Soft matte clay material.
- Subtle translucency on selected ice details.

The dragon must look like a lovable magical companion, not a frightening monster.

Avoid aggressive teeth, sharp claws, realistic scales and overly complicated textures.

The wizard and dragon must clearly belong to the same visual universe.

### Required dragon animation clips

| Animation | Description |
|---|---|
| Idle | Natural breathing and gentle tail movement |
| Blink | Single and occasional double blinking |
| LookAround | Curious environmental awareness |
| LookAtTarget | Eyes and head follow a target |
| Walk | Cute short walking steps |
| Run | Playful short running animation |
| TakeOff | Crouch, flap wings and lift off |
| Fly | Natural looping flight |
| Glide | Smooth aerial gliding |
| Land | Wing braking and soft ground contact |
| StandToSit | Natural sitting transition |
| SitIdle | Relaxed seated idle |
| SitToStand | Natural standing transition |
| Yawn | Opens mouth and closes eyes |
| Stretch | Stretches wings and body |
| SleepEnter | Curls into sleeping position |
| SleepIdle | Gentle sleeping breathing |
| WakeUp | Wakes up and stretches |
| IceBreath | Breathes harmless magical ice particles |
| Sneeze | Cute sneeze with snowflakes |
| Celebrate | Happy wing flap and small jump |
| HeadTilt | Curious head movement |
| Peek | Peeks around an object |
| Wave | Waves one paw |
| ReadBook | Looks at a magical spellbook |

Each animation must be named consistently and verified after GLB export.

Use an animation state machine with crossfading and interruption handling.

The character must never teleport between poses during ordinary scrolling.

## 8. Mandatory ArtCraft production workflow

Use ArtCraft Studio as the primary creative generation and visual development software.

Official website:

https://www.getartcraft.com/studio

Use ArtCraft for:

- Character concept development.
- Character design iterations.
- Reference image generation.
- Multi-angle character references.
- Character style consistency.
- Image-to-3D mesh generation.
- Magical prop development.
- Visual composition.
- Scene planning.
- Material and texture exploration.

### Character production pipeline

1. Study the supplied wizard reference.
2. Establish a shared visual style guide.
3. Generate wizard character references.
4. Generate ice dragon character references.
5. Produce consistent front, side, rear and three-quarter views.
6. Generate initial 3D meshes using ArtCraft.
7. Import the generated meshes into Blender.
8. Clean unnecessary geometry.
9. Correct anatomical and mesh defects.
10. Perform retopology where necessary.
11. Create clean UV maps.
12. Prepare physically based clay materials.
13. Create skeletal rigs.
14. Create facial shape keys.
15. Produce required animation clips.
16. Test deformation and weight painting.
17. Export optimised GLB models.
18. Validate models inside the actual Three.js website.
19. Adjust lighting and materials to match the approved references.
20. Perform final visual quality assessment.

Use ArtCraft where it genuinely supports the required operation.

Do not assume ArtCraft can independently produce production-ready rigging or every required skeletal animation.

Use Blender for operations that ArtCraft does not reliably support.

If ArtCraft cannot be controlled automatically, prepare the exact asset generation prompts, operation instructions and required output specifications.

Do not claim that an asset has been generated if the actual file does not exist.

### Required asset deliverables

- wizard.blend
- wizard.glb
- dragon.blend
- dragon.glb
- Wizard reference sheet.
- Dragon reference sheet.
- Character material specifications.
- Animation manifest.
- Magic particle assets.
- Spellbook model.
- Wizard staff model.
- Ice crystal model.
- Optimised mobile assets.
- Static fallback character renders.
- Asset licence and provenance manifest.

Store editable source assets separately from optimised production assets.

## 9. Scene 01 — The Awakening

The first visit starts with an immersive white screen.

Display the elderly wizard standing in the centre of the viewport.

### Initial composition

- Pure white background.
- Wizard centred horizontally and vertically.
- Soft contact shadow underneath.
- Minimal ambient magical particles.
- No unnecessary decorations.
- No visible navigation clutter.
- Subtle text underneath:

"Click to begin the magic."

Provide a clearly accessible "Skip intro" control.

### Wizard idle behaviour

Before interaction:

- Naturally blinks.
- Breathes gently.
- Occasionally reads the spellbook.
- Staff orb glows softly.
- Looks towards the visitor's cursor.
- Occasionally tilts his head.
- Makes small natural movements.

Do not play all animations simultaneously.

The wizard should feel alive rather than mechanically looping.

### User interaction

When the visitor clicks or taps the wizard:

- Wizard notices the interaction.
- Looks towards the visitor.
- Closes the spellbook.
- Raises the magical staff.
- Begins the summoning sequence.

The same interaction must work using keyboard controls.

## 10. Scene 02 — The Summoning

Create a cinematic but brief magical transition.

### Sequence

0.0–0.5 seconds:

The wizard closes his spellbook and prepares the staff.

0.5–1.2 seconds:

The staff orb begins glowing blue. Small magical particles orbit the staff.

1.2–2.0 seconds:

The wizard raises the staff and casts a magical spell.

2.0–2.8 seconds:

A soft frost-blue magical portal appears.

2.8–3.5 seconds:

The ice dragon emerges from the portal and flaps its wings.

3.5–4.5 seconds:

The dragon flies towards its designated hero position as the homepage content appears.

4.5–5.0 seconds:

The dragon lands naturally. The wizard disappears from the scene through a subtle magical effect.

Treat these timings as initial choreography targets. Refine them based on actual browser testing.

### Visual effects

- Soft magical light.
- Snowflakes.
- Small glowing particles.
- Frost-blue ribbons of energy.
- Subtle light distortion.
- Minimal bloom.
- Gentle camera movement.
- Soft white transition.

Avoid full-screen flashing effects, excessive camera shake, seizure-inducing effects or long blocking animations.

The transition must never prevent the user from accessing the website.

Returning visitors should have the option to replay the introduction, but should not be forced to watch it again.

## 11. Scene 03 — Homepage hero

After the summoning, transition seamlessly into the existing homepage introduction.

### Desktop layout

Left side:

- Existing name.
- Existing professional headline.
- Existing introduction.
- Existing primary call-to-action.
- Existing secondary call-to-action.
- Relevant existing contact or professional links.

Right side:

- Interactive real-time 3D ice dragon.
- Soft floor shadow.
- Minimal floating ice particles.
- Natural idle animation.

Top:

- Clean professional navigation based on the existing website structure.
- Mobile navigation.
- Optional replay magic button.

Bottom:

- Subtle scroll indicator.

Do not overlay readable text with the dragon.

Preserve the existing professional message instead of automatically replacing it with generic magical marketing copy.

### Dragon landing

The dragon flies towards the right side of the hero.

It must:

1. Approach the landing position.
2. Slow its flight.
3. Spread its wings to brake.
4. Touch the ground with its feet.
5. Settle its body.
6. Fold its wings.
7. Look towards the visitor.
8. Begin natural idle animation.

Ensure the dragon does not visibly slide through the floor or float unnaturally.

### Interactive behaviour

- Eyes follow the cursor within natural limits.
- Clicking the head triggers a friendly reaction.
- Clicking the nose occasionally triggers a snowflake sneeze.
- Clicking the body may trigger a small playful animation.
- Wings and tail occasionally move.
- Idle behaviour remains subtle while visitors read.

## 12. Persistent scroll-driven dragon

The ice dragon is a persistent character throughout the entire website.

Do not create and destroy a new dragon model for every section.

Maintain one primary character instance whenever practical.

Use a persistent 3D scene and map character positions to actual HTML section anchors.

The dragon must respond to page scrolling, section transitions and user interactions.

### Behaviour principles

- Use GSAP for world position, camera and cinematic transitions.
- Use AnimationMixer for skeletal animation.
- Use a state machine for character behaviour.
- Use procedural animation only for appropriate secondary movements.
- Blend animation states smoothly.
- Support forward and reverse scrolling.
- Handle fast scrolling and skipped sections.
- Handle resizing and orientation changes.
- Recalculate character anchors when layouts change.
- Prevent overlapping content.
- Do not hijack normal scrolling.

### Suggested choreography

Adapt the following choreography to the actual section structure discovered during the website audit.

| Section | Dragon position | Behaviour |
|---|---|---|
| Hero | Right | Lands, stands and blinks |
| About | Left | Walks over, sits and yawns |
| Experience | Right | Looks towards career milestones |
| Skills | Left | Interacts with a spellbook |
| Knowledge graph | Corner or outer edge | Summons and observes the graph |
| Projects | Alternating positions | Curiously observes project cards |
| Services | Right | Small idle gestures |
| Contact | Left or bottom | Curls up and sleeps |

If the existing website contains additional sections, design suitable character choreography for them.

The sequence is not a requirement to create new professional content.

### Natural idle system

Develop a weighted random idle animation scheduler.

Potential behaviours:

- Normal breathing.
- Single blink.
- Double blink.
- Tail movement.
- Slight wing adjustment.
- Head tilt.
- Look around.
- Yawn.
- Stretch.
- Small paw movement.

Introduce randomised cooldowns to prevent repetitive behaviour.

Avoid triggering yawns or exaggerated movements too frequently.

The dragon must prioritise active transitions over idle animations.

### State priority

The following order defines animation priority:

1. Critical scene transition.
2. Scroll-driven movement.
3. Explicit user interaction.
4. Section-specific animation.
5. Natural idle animation.

When the visitor scrolls rapidly, interrupt or shorten nonessential animations gracefully.

## 13. Scene — Career experience

Retain the original professional experience and employment information.

Present the content using a refined timeline if this improves the existing layout.

Potential visual treatment:

- Thin connecting timeline.
- Clean company names.
- Job titles.
- Employment dates.
- Existing responsibilities.
- Existing achievements.

The dragon may cast a subtle ice spell when a milestone enters the viewport.

Milestones should become visible without requiring animation completion.

Do not turn professional experience into fictional magical quests or replace real job titles with fantasy terminology.

## 14. Scene — Skills and technologies

Retain all existing verified technical skills.

Organise them using the categories already present in the portfolio or appropriate groupings derived from the existing content.

Possible categories:

- Software engineering.
- Artificial intelligence.
- Frontend engineering.
- Backend engineering.
- Databases.
- Infrastructure.
- DevOps.
- Architecture.
- Technical leadership.
- Developer tooling.

The dragon can sit beside an open magical spellbook.

Technology icons may emerge subtly from the spellbook as visitors scroll.

Use official technology logos where licensing permits.

Avoid inventing skill proficiency percentages or years of experience.

Do not present tools as professional expertise unless supported by the original portfolio.

## 15. Scene — Knowledge Universe

Create a dedicated interactive 3D knowledge graph section inspired by Obsidian's graph view.

Suggested heading:

"Explore My Knowledge Universe"

Suggested subtitle:

"Everything I've learned, built and explored — interconnected."

The purpose of the graph is to demonstrate how my knowledge, technical experience, projects and professional interests connect.

It must be a genuine interactive knowledge graph, not a decorative particle animation or static illustration.

### Visual design

- White or subtle frost-white background.
- Floating three-dimensional graph nodes.
- Soft clay sphere or crystal-inspired nodes.
- Thin connections.
- Category-based node colours.
- Subtle lighting.
- Smooth camera movement.
- Readable labels.
- Minimal bloom.
- Visually balanced clusters.
- Sufficient empty space between clusters.

The graph should resemble a navigable knowledge universe.

Avoid excessive animation, excessive connections, unreadable text and visually overwhelming layouts.

### Knowledge data

Inspect existing knowledge content and graph data before creating the new graph.

Preserve existing nodes, relationships and descriptions where appropriate.

If no graph data exists, create an initial graph using only verified portfolio content.

Potential node types:

- Knowledge domain.
- Topic.
- Technology.
- Engineering concept.
- Project.
- Professional experience.
- Service.
- Public article.
- Public learning note.

Potential relationship types:

- Contains.
- Uses.
- Related to.
- Applied in.
- Depends on.
- Implements.
- Explored through.

Do not generate arbitrary relationships merely to make the graph look dense.

Every meaningful relationship should have an understandable reason.

### Graph data structure

Use typed, validated data.

Example node:

```json
{
  "id": "example-node",
  "label": "Verified knowledge topic",
  "type": "concept",
  "category": "software-engineering",
  "summary": "A description derived from verified portfolio content.",
  "contentPath": "/knowledge/example-node",
  "relatedProjectIds": [],
  "sourceReferences": [],
  "tags": []
}
```

Example edge:

```json
{
  "source": "example-node",
  "target": "related-node",
  "type": "related-to",
  "description": "Verified reason these topics are connected."
}
```

Use stable node IDs.

Validate all edge references.

Prevent orphan references and unintended duplicate relationships.

Do not expose private notes, secrets or confidential professional information.

### Required graph interactions

- Click and drag to rotate the universe.
- 360-degree exploration.
- Scroll or pinch to zoom.
- Pan controls.
- Hover tooltips.
- Hover to highlight related nodes.
- Click to select a node.
- Smooth camera movement towards the selected node.
- Highlight immediate neighbours.
- Fade unrelated nodes.
- Explore related nodes.
- Expand or collapse knowledge clusters where appropriate.
- Drag individual nodes where appropriate.
- Search by node name, category or keyword.
- Filter by category.
- Reset camera.
- Return to overview.
- Zoom in and out using explicit controls.
- Fullscreen exploration.
- Optional automatic rotation.
- Pause automatic rotation during interaction.
- Browser back and forward navigation for selected knowledge nodes.
- Shareable deep links to individual nodes.
- Keyboard-accessible alternative navigation.

### Graph interaction mode

Prevent conflict between page scrolling and graph controls.

Normal page scrolling must remain available.

Use an explicit graph exploration state or appropriately scoped pointer interactions.

Provide clear controls for entering and exiting graph exploration.

On mobile:

- Single-finger drag rotates the graph.
- Pinch zooms.
- Clearly visible exit or reset controls.
- Touch-friendly node selection.
- Bottom-sheet node details.

Do not trap the visitor inside the graph.

### Node selection experience

When a node is selected:

1. Stop automatic rotation.
2. Calculate a suitable camera target.
3. Smoothly move the camera towards the selected node.
4. Keep the node visible.
5. Highlight connected nodes and edges.
6. Reduce opacity of unrelated nodes.
7. Open the knowledge detail panel.
8. Allow navigation to connected nodes.

When another node is selected, transition smoothly without resetting the entire graph.

### Knowledge detail panel

Desktop:

A clean right-side panel.

Mobile:

A responsive bottom sheet.

Display verified information where available:

- Node title.
- Category.
- Summary.
- Detailed explanation.
- Related concepts.
- Related technologies.
- Related projects.
- Relevant professional experience.
- Public references.
- Public articles or notes.
- Navigation to connected nodes.

The detail panel must support long content without overflowing the viewport.

Use semantic HTML for the panel.

Provide visible close and back controls.

### Obsidian compatibility

Support an optional workflow for importing approved public Markdown notes.

Support:

- Markdown frontmatter.
- Tags.
- Wiki links.
- Backlinks.
- Explicit relationships.
- Category metadata.
- Stable slugs.
- Public/private visibility.

Only publish notes explicitly approved for public use.

Default to an allowlist of publishable notes.

Do not copy an entire personal Obsidian vault into the public website.

Generate graph JSON at build time where practical.

A database is not required for the initial implementation unless the existing website already depends on one.

### Graph performance

- Use efficient node rendering.
- Reuse geometries and materials.
- Consider instancing for large graphs.
- Avoid creating a unique expensive material for each node.
- Reduce labels at distant zoom levels.
- Reveal more detail as visitors zoom closer.
- Limit expensive physics simulation after the layout stabilises.
- Use stable initial layout positions.
- Pause simulation and rendering when not needed.
- Support adaptive rendering quality.
- Avoid excessive draw calls.

Test actual graph performance with realistic datasets and synthetic datasets containing 100, 500 and 1,000 nodes.

Do not introduce fictional knowledge nodes into production for performance testing.

### Dragon choreography in the graph section

When the visitor approaches the graph:

1. Dragon walks or flies towards the section.
2. Dragon looks towards the graph.
3. Dragon casts a small ice spell.
4. Nodes appear through a subtle reveal.
5. Connections become visible.
6. Dragon moves to a safe position outside the primary graph interaction area.
7. Dragon sits and observes.

While the user explores:

- Dragon occasionally blinks.
- Dragon may look towards a selected node.
- Dragon may tilt its head.
- Dragon remains unobtrusive.

Do not allow the dragon to block node labels, graph controls or the knowledge detail panel.

## 16. Scene — Featured projects

Use the existing portfolio projects and associated information.

Preserve actual:

- Project names.
- Descriptions.
- Screenshots.
- Technology stacks.
- Project links.
- Existing case studies.
- Verified achievements.

Create a premium visual showcase with large, carefully composed project cards.

Potential interaction:

When hovering over a project, the dragon looks towards the selected card.

When a project becomes active, the dragon may peek from the side or make a small curious gesture.

Avoid repeated animated gimmicks that distract from project information.

Project cards must remain accessible and independently interactive.

Do not fabricate project screenshots or results.

## 17. Scene — Contact and farewell

Retain all existing contact details and communication options.

The final section should feel calm and complete.

The dragon walks towards its final resting position, stretches, curls up and falls asleep.

While sleeping:

- Gentle breathing.
- Subtle tail movement.
- Occasional small wing adjustment.
- Soft shadow.

When the visitor interacts with a contact button, the dragon can briefly wake up and respond happily.

The contact action itself must execute immediately without waiting for animation completion.

Provide an optional "Replay the magic" control.

If the user scrolls back towards the top, the dragon should wake up and transition naturally towards the appropriate position.

## 18. 3D scene architecture

Design a modular and maintainable architecture.

Suggested responsibilities:

- SceneProvider.
- PersistentCanvas.
- CharacterManager.
- WizardCharacter.
- DragonCharacter.
- CharacterAnimationController.
- CharacterStateMachine.
- ScrollDirector.
- SceneRegistry.
- CameraController.
- LightingRig.
- MagicEffects.
- PointerTracking.
- IdleBehaviourScheduler.
- QualityManager.
- KnowledgeGraphScene.
- KnowledgeGraphController.
- KnowledgeDetailPanel.
- AssetLoader.
- AudioManager.
- MotionPreferences.
- ErrorBoundary.
- StaticFallback.

Do not create a monolithic animation component.

Separate:

- Application state.
- Character state.
- Scroll progress.
- Animation playback.
- Camera state.
- Graph interaction state.
- User preferences.

Ensure a single controller owns each animated property at any given time.

Prevent GSAP, skeletal animation, procedural animation and camera controls from fighting over the same values.

Clean up event listeners, timers, GSAP timelines, geometries, textures and animation actions appropriately.

## 19. Lighting and rendering

Recreate premium studio-quality clay rendering.

Use:

- Large soft key light.
- Soft fill light.
- Subtle rim light.
- Ambient illumination.
- Physically based materials.
- Soft contact shadows.
- Controlled tone mapping.
- Correct colour management.
- Subtle ambient occlusion where performant.

Character materials should have:

- Moderate-to-high roughness.
- Low metallic values.
- Soft specular highlights.
- Rounded sculpted surfaces.
- Subtle material variation.

Ice crystals may use more reflective or translucent materials, but limit their rendering cost.

The 3D scene should blend seamlessly into the white HTML background.

Avoid visible canvas boundaries.

Do not overuse bloom or make clay characters look like glossy plastic toys.

## 20. User experience and human feel

The experience must feel handcrafted, intentional and responsive.

Prioritise:

- Natural animation timing.
- Anticipation before movement.
- Follow-through after movement.
- Subtle squash and stretch where appropriate.
- Natural facial expressions.
- Consistent character personality.
- Smooth interruption handling.
- Clear interaction feedback.
- Predictable navigation.
- Comfortable reading.
- Consistent spacing.
- Clear visual hierarchy.

Every animation must serve at least one purpose:

- Communicating a state.
- Guiding attention.
- Providing feedback.
- Establishing character personality.
- Supporting storytelling.

Remove animations that exist only to demonstrate technical capability.

Use professional content as the primary experience and magic as the supporting experience.

The target balance is approximately 70% professional portfolio and 30% magical interaction.

## 21. Audio design

Audio is optional and disabled by default.

Potential effects:

- Staff charging.
- Soft magical spell.
- Dragon wing flap.
- Gentle landing.
- Small snowflake sparkle.
- Cute yawn.
- Subtle contact interaction.

Do not autoplay audio without explicit user permission.

Provide a clear mute control if audio is enabled.

Ensure the entire experience works without sound.

## 22. Responsive design

Design independently for:

- Large desktop monitors.
- Standard laptops.
- Tablets.
- Portrait mobile.
- Landscape mobile.

Do not merely scale down the desktop scene.

### Mobile requirements

- Smaller 3D character.
- Simplified choreography.
- Responsive content-first layout.
- Touch-friendly interactions.
- Reduced particle counts.
- Lower rendering resolution where necessary.
- Simplified shadows.
- Correct mobile viewport handling.
- Graph bottom sheet.
- Pinch-to-zoom support.
- No horizontal overflow.
- No text overlapping characters.
- No hidden essential controls.

If the device cannot render the full 3D experience smoothly, use an appropriate reduced-quality or static fallback.

All professional information must remain available.

## 23. Performance requirements

The website must remain fast despite its 3D elements.

Target the following Core Web Vitals at the 75th percentile where sufficient real-user data is available:

| Metric | Target |
|---|---|
| Largest Contentful Paint | 2.5 seconds or less |
| Interaction to Next Paint | 200 ms or less |
| Cumulative Layout Shift | 0.1 or less |

Additional development targets:

- Smooth 60 FPS on capable desktop hardware.
- Stable and usable performance on mainstream mobile devices.
- Adaptive quality instead of unbounded rendering cost.
- No severe scrolling stutter.
- No unnecessary background rendering.
- No visible character-loading flicker.

### Asset optimisation

- Compress GLB geometry.
- Use compressed textures.
- Remove unused bones and materials.
- Optimise animation keyframes.
- Deduplicate assets.
- Avoid unnecessarily large textures.
- Use device-appropriate asset versions.
- Preload critical assets intelligently.
- Lazy-load nonessential assets.
- Cache versioned static resources.
- Pause offscreen animations.
- Stop unnecessary rendering when tabs are hidden.
- Dispose of GPU resources when no longer needed.

Establish an initial compressed asset budget of approximately 3 MB per primary character, then refine based on measured visual quality and performance.

Do not sacrifice essential visual quality merely to meet an arbitrary budget.

### Loading strategy

Render the semantic homepage immediately.

The visitor must not be forced to download both complete character assets before accessing the professional portfolio.

Show a graceful loading state for the optional wizard introduction.

If assets fail to load, skip the 3D sequence and display the standard homepage.

Do not leave the website blocked behind a loading animation.

## 24. Accessibility

Target WCAG 2.2 AA.

Requirements:

- Full keyboard navigation.
- Visible focus indicators.
- Accessible navigation menus.
- Semantic HTML.
- Meaningful heading hierarchy.
- Sufficient colour contrast.
- Accessible interaction labels.
- Reduced-motion support.
- Screen-reader-friendly professional content.
- Accessible knowledge graph list alternative.
- Accessible node detail panels.
- Correct focus management.
- Escape-key handling.
- No keyboard traps.
- No autoplay sound.
- No hazardous flashing.
- Accessible skip-intro control.

Respect prefers-reduced-motion.

When reduced motion is enabled:

- Skip cinematic flight transitions.
- Use subtle fades or immediate state changes.
- Disable unnecessary idle movement.
- Disable automatic graph rotation.
- Preserve graph exploration using accessible controls.
- Preserve all professional information.

The 3D characters must be progressive enhancement, not a dependency for accessing content.

## 25. SEO and GEO

Preserve and improve the existing portfolio's discoverability.

All important professional information must exist as crawlable semantic HTML.

Do not render essential content exclusively inside WebGL or canvas.

Inspect and preserve:

- Existing title tags.
- Existing descriptions.
- Canonical URLs.
- Open Graph metadata.
- Social sharing metadata.
- Existing indexed routes.
- Existing structured data.
- Sitemap.
- Robots directives.

Improve where appropriate:

- Static generation or server-side rendering.
- Search-friendly project pages.
- Public knowledge detail pages.
- Internal linking.
- Descriptive headings.
- Image alternative text.
- Accurate professional identity information.
- Answer-first content organisation.
- Clear descriptions of expertise and services.

Use appropriate structured data such as Person, ProfilePage, WebSite, BreadcrumbList and relevant CreativeWork types where applicable.

Do not publish unsupported claims or fabricate structured data.

Ensure the homepage remains readable to search engines and AI answer engines without requiring the wizard introduction.

Knowledge graph nodes with substantial public content should have accessible, indexable HTML pages where appropriate.

## 26. Security and privacy

Follow secure development practices.

- Do not expose API keys.
- Do not commit credentials.
- Do not publish environment variables.
- Do not expose internal company information.
- Sanitise Markdown and imported content.
- Prevent cross-site scripting.
- Validate graph data.
- Validate external URLs.
- Apply appropriate security headers.
- Configure Content Security Policy.
- Audit dependencies.
- Remove unnecessary dependencies.
- Preserve existing analytics privacy controls.
- Avoid unnecessary third-party tracking.
- Do not upload private repository data to external AI services.

Review third-party assets, tools and generated materials for licensing and security considerations.

Maintain a public-content allowlist for knowledge graph publishing.

Do not deploy or change production infrastructure without approval.

## 27. Browser testing and quality assurance

Use a real browser and Playwright.

Run functional, visual and performance tests.

### Mandatory scenarios

- First visit.
- Wizard idle animation.
- Wizard click interaction.
- Wizard keyboard interaction.
- Complete summoning sequence.
- Skip introduction.
- Returning visitor.
- Dragon landing.
- Slow scrolling.
- Rapid scrolling.
- Reverse scrolling.
- Skipping multiple sections.
- Navigation link interaction.
- Window resizing.
- Mobile orientation change.
- Dragon blinking.
- Dragon yawning.
- Dragon sleeping.
- Dragon wake-up.
- Graph rotation.
- Graph zoom.
- Graph pan.
- Node hover.
- Node selection.
- Camera focus.
- Related node navigation.
- Graph searching.
- Category filtering.
- Fullscreen graph.
- Graph reset.
- Graph exit.
- Deep-linked knowledge nodes.
- Keyboard navigation.
- Reduced motion.
- WebGL unavailable.
- Asset loading failure.
- Slow network.
- Contact links.
- Existing project links.
- Browser back and forward navigation.

Test representative viewport widths including 320px, 375px, 390px, 768px, 1024px, 1440px and 1920px.

Use Chromium, Firefox and WebKit where supported.

### Visual inspection

Capture and inspect real browser screenshots.

Check for:

- Text overlap.
- Character overlap.
- Broken layouts.
- Clipped elements.
- Unexpected horizontal scrolling.
- Incorrect shadows.
- Character deformation.
- Animation snapping.
- Broken materials.
- Unnatural movement.
- Graph label collision.
- Unreadable text.
- Inconsistent spacing.
- Excessive effects.
- Broken mobile layouts.

Do not rely solely on passing automated tests.

Visually review the entire website from the introduction to the footer.

## 28. Implementation phases

### Phase 1 — Discovery

- Inspect existing live website.
- Inspect source repository.
- Create content inventory.
- Document current architecture.
- Capture baseline screenshots.
- Measure existing performance.
- Identify content preservation requirements.

### Phase 2 — Creative development

- Establish visual identity.
- Create ArtCraft character concepts.
- Produce character turnaround references.
- Design desktop and mobile layouts.
- Establish scroll choreography.
- Design knowledge graph interface.

### Phase 3 — Character production

- Generate initial meshes.
- Refine assets in Blender.
- Create rigs.
- Create facial expressions.
- Produce animation clips.
- Export GLB assets.
- Validate appearance and animation.

### Phase 4 — Website foundation

- Preserve existing content.
- Implement responsive layouts.
- Implement navigation.
- Implement semantic HTML.
- Establish SEO foundation.
- Implement accessibility controls.

### Phase 5 — 3D experience

- Implement persistent rendering.
- Implement character controllers.
- Implement wizard introduction.
- Implement summoning sequence.
- Implement dragon flight and landing.
- Implement scroll choreography.
- Implement character interaction and idle behaviours.

### Phase 6 — Knowledge graph

- Extract and validate knowledge data.
- Build graph renderer.
- Implement exploration controls.
- Implement camera focus.
- Implement search and filters.
- Implement detail panels.
- Implement deep links.
- Implement accessible alternative navigation.

### Phase 7 — Optimisation

- Compress assets.
- Optimise rendering.
- Optimise loading.
- Implement adaptive quality.
- Implement fallbacks.
- Improve mobile performance.

### Phase 8 — Validation

- Run unit tests.
- Run integration tests.
- Run Playwright tests.
- Perform visual review.
- Perform accessibility review.
- Perform SEO review.
- Perform dependency and security review.
- Fix identified defects.

### Phase 9 — Delivery

- Prepare production build.
- Document deployment.
- Document asset regeneration.
- Document knowledge graph maintenance.
- Provide final implementation report.
- Provide measured performance results.
- Document remaining limitations.

## 29. Autonomous execution rules

Work autonomously and make appropriate technical decisions without repeatedly asking unnecessary questions.

Before implementing unfamiliar functionality, consult current official documentation.

Use the existing codebase and established project conventions.

Do not introduce unnecessary abstractions or dependencies.

Do not claim to have completed a task unless its actual implementation has been verified.

Do not use mock characters, static placeholder graphs or fake project data as the final implementation.

Temporary placeholders may be used during development but must be clearly identified and replaced before final acceptance.

If a required external tool, creative asset or permission is unavailable:

- Document the exact blocker.
- Complete all independent work.
- Prepare precise instructions for the missing operation.
- Do not fabricate completion.

Review your own implementation from the perspective of:

- A recruiter.
- A prospective client.
- A software engineer.
- A creative director.
- A first-time mobile visitor.
- A keyboard-only visitor.

Improve anything that appears confusing, visually inconsistent or unnecessarily complicated.

## 30. Final acceptance criteria

The project is complete only when:

- Existing professional content has been audited and preserved.
- The wizard matches the approved cute 3D clay visual direction.
- The wizard responds to user interaction.
- The magical summoning sequence works.
- The ice dragon flies and lands naturally beside the homepage introduction.
- The dragon persists throughout the website.
- The dragon changes positions smoothly while scrolling.
- Blinking, yawning, sitting and sleeping animations work.
- Rapid and reverse scrolling do not break animations.
- The knowledge graph is genuinely three-dimensional and interactive.
- Visitors can rotate, zoom, search and filter the graph.
- Clicking a knowledge node focuses the camera and displays actual details.
- Graph interaction does not interfere with ordinary page scrolling.
- Desktop and mobile layouts work correctly.
- Existing contact and project links work.
- Professional content remains available without WebGL.
- Reduced-motion and keyboard accessibility work.
- SEO metadata and structured data are valid.
- Performance has been measured.
- Automated tests pass.
- Real browser screenshots have been visually reviewed.
- No known critical defects remain.
- All limitations and unresolved issues are documented.

## 31. Final deliverables

Deliver:

1. Complete production-ready website source code.
2. Existing content audit.
3. Content migration report.
4. Creative design system.
5. ArtCraft generation prompts and creative source assets.
6. Editable Blender character files.
7. Optimised GLB character files.
8. Character animation manifest.
9. Scroll choreography documentation.
10. Interactive knowledge graph implementation.
11. Verified knowledge graph dataset.
12. Knowledge publishing documentation.
13. Desktop and mobile screenshots.
14. Automated test suite.
15. Performance report.
16. Accessibility report.
17. Security review.
18. SEO and GEO review.
19. Deployment instructions.
20. Known limitations and maintenance guide.

## 32. Final creative standard

Do not build a conventional portfolio with a 3D model simply placed inside the hero banner.

Build a cohesive experience where the characters, storytelling, scroll choreography, professional content and interactive knowledge graph work together.

The wizard should create curiosity.

The dragon should create personality.

The knowledge graph should demonstrate technical depth.

The professional content should establish credibility.

The final website should be memorable without becoming difficult to use.

Begin by analysing the existing website and repository, documenting the original content, and preparing the creative and technical foundation. Then proceed through implementation, testing and refinement until all achievable acceptance criteria have been satisfied.
