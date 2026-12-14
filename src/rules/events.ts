import type { Direction, Point } from './grid';
import type { Area } from './tileMap';

/** Who did something: the prospector, or a monster by its id. */
export type ActorId = 'prospector' | `monster-${number}`;

/** Why a step was refused. */
export type BlockedBy = 'wall' | 'chasm' | 'well' | 'doorway';

/**
 * What happened in a turn, as the rules engine reports it. These play the
 * role of Godot's signals: the presentation turns them into words, and the
 * renderer into movement.
 */
export type LabEvent =
  | { readonly kind: 'moved'; readonly actor: ActorId; readonly from: Point; readonly to: Point; readonly direction: Direction }
  | { readonly kind: 'blocked'; readonly by: BlockedBy; readonly at: Point }
  | { readonly kind: 'bumped'; readonly actor: ActorId; readonly target: ActorId; readonly direction: Direction }
  | { readonly kind: 'waited' }
  | { readonly kind: 'enteredArea'; readonly area: Area }
  | { readonly kind: 'itemUnderfoot'; readonly item: number }
  | { readonly kind: 'spotted'; readonly monster: ActorId }
  | { readonly kind: 'sightChanged' };
