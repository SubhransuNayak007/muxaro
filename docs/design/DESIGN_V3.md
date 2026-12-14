# MUXARO design language: editorial workbench

This document records the current design direction for the web product. It combines the actual product structure with principles from UI UX Pro Max, Impeccable, Taste, Hallmark, and Emil Kowalski's design engineering work. These are working design rules, not a claim that every route has already been fully migrated.

## Overview

MUXARO should feel like a calm workbench for turning files and ideas into finished work. The interface favors a clear task, a visible working surface, concise tool discovery, and honest status over decorative panels. Reference products inform hierarchy and craft only; MUXARO does not copy their layouts, brand assets, or signature styling.

The homepage uses a warmer editorial treatment: a light paper wash, a serif headline with an italic phrase, generous whitespace, and a translucent capsule navigation. Its primary action stays the real file intake; MUXARO product routes and imagery provide the supporting story.

## Colors

- Light canvas: mineral paper `#F7F6F3` with a near-white working surface.
- Dark canvas: neutral graphite `#101214` with raised surfaces reserved for controls and active work.
- Brand action: the existing cobalt accent token. Use it for the primary action, focus, and selected state.
- Borders and dividers use the semantic `--muxaro-border` ramp.
- Keep status colors semantic. Include a text label or icon when status matters; color alone does not carry the meaning.

Use the semantic CSS tokens in `apps/web/app/globals.css`. Keep user-selectable theme colors working through those tokens rather than introducing another theme mechanism.

## Typography

- Use the existing Geist family for product UI and navigation.
- The homepage hero uses Merriweather for its display line; other display and interface headings use Geist.
- Display headings use a tight, responsive scale with readable wrapping and a short line length.
- Body copy stays at a comfortable reading size and explains the user's next step.
- Use monospace for values that users compare or copy, not for decorative labels.
- Avoid eyebrow labels on every section and avoid all-caps microcopy with artificial tracking.

## Layout

- The homepage leads with its real input and upload workflow. It uses one working surface and no ornamental browser mockup.
- Use wide, consistent content edges. Keep section widths readable instead of stretching text across the screen.
- Prefer compact rows for large directories and saved work. Reserve cards for distinct tasks that benefit from separate actions.
- Use progressive disclosure for advanced controls; keep them available without putting them in the first decision path.
- At narrow widths, stack the actual task controls in order and keep touch targets at least 44px where practical.

## Elevation and depth

- Flat surfaces and fine borders establish the base hierarchy.
- Use one modest shadow for a working surface that must separate from the page. Avoid stacked shadows and nested glass effects.
- No ambient glow, animated pointer-following decoration, or gradients that obscure content.

## Shapes

- Use small-to-medium corner radii for controls and a slightly larger radius for a primary workspace surface.
- Keep icon backgrounds quiet. Icons support scanning; labels carry meaning.
- Avoid turning every link, filter, and label into a pill.

## Components

- Primary controls have a clear label, a visible focus state, and a distinct pressed/disabled state.
- Hover feedback is short and limited to color, opacity, or a small transform. Do not animate layout dimensions.
- Menus and dialogs open from their trigger and remain keyboard operable. Escape closes transient surfaces where appropriate.
- Loading, empty, error, and success states describe the real work and offer a useful recovery action.
- Theme changes preserve the user's selected theme and respect reduced-motion settings.

## Do's and don'ts

- Keep the real route, API, file, and tool behavior behind visual changes.
- Use authentic product controls as the main visual instead of fabricated screenshots.
- Keep user history and recent-work data real. Show an empty state when no data exists.
- Avoid redundant cards, fake metrics, placeholder content, decorative dots, and status claims that are not measured.
- Validate keyboard use, contrast, reduced motion, and narrow/mobile layouts before calling a surface finished.
