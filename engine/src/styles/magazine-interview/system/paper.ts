import {composePaper, type ComposeData} from '../../../creative-kit/compose/schema.ts';

/** The paper a full-screen magazine page is printed on. The recorded caption asks here for its ink, so it can always be read on its page. */
export function magazinePaper(scene: {family: string; data: unknown}): 'navy' | 'cream' {
  const variant = (scene.data as {variant?: string} | null)?.variant;
  switch (scene.family) {
    case 'checklist': case 'comparison': case 'verdict': return 'cream';
    case 'chat-thread': return variant === 'notifications' ? 'navy' : 'cream';
    case 'figures': return variant === 'bars' ? 'cream' : 'navy';
    case 'compose': return composePaper(scene.data as ComposeData);
    default: return 'navy';
  }
}
