export interface Achievement {
  id: string;
  name: string;
  description: string;
  icon: string;
  reward?: string;
}

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first_steps', name: 'Erste Schritte', description: 'Schließe Level 1 ab', icon: '🚀', reward: 'Hintergrund „Pixel-Dämmerung“' },
  { id: 'coin_collector', name: 'Münzsammler', description: 'Sammle insgesamt 50 Münzen', icon: '🪙' },
  { id: 'treasure_hunter', name: 'Schatzjäger', description: 'Sammle insgesamt 200 Münzen', icon: '💰', reward: 'Hintergrund „Goldrausch“' },
  { id: 'bug_squasher', name: 'Bug-Jäger', description: 'Besiege 10 Bugs durch Draufspringen', icon: '🐞', reward: 'Hintergrund „Platine“' },
  { id: 'flawless', name: 'Fehlerfrei', description: 'Schließe ein Level ohne Lebensverlust ab', icon: '🛡️' },
  { id: 'perfectionist', name: 'Perfektionist', description: 'Erreiche 3 Sterne in einem Level', icon: '⭐' },
  { id: 'speedy', name: 'Turbo-Takt', description: 'Schlage die Bestzeit-Vorgabe eines Levels', icon: '⚡' },
  { id: 'jumper', name: 'Sprungfeder', description: 'Springe insgesamt 250 Mal', icon: '🦘' },
  { id: 'persistent', name: 'Nicht aufgeben', description: 'Scheitere 20 Mal – und mach weiter', icon: '💪' },
  { id: 'kernel_master', name: 'Kernel-Meister', description: 'Schließe alle Level ab', icon: '👑', reward: 'Hintergrund „Kernel-Aurora“ & Dock „Aurora“' },
];

export const LEVEL_COUNT = 5;
