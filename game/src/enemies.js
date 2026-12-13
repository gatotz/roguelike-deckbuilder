// Ember Pact — enemies: spawn, intent picking, and their turn.

import { ENEMY_DEFS } from './config.js';
import { rngInt, rngWeighted } from './random.js';
import { dealDamage, tickBurn } from './cards.js';

export function spawnEnemy(kind, stage, rng) {
  const def = ENEMY_DEFS[kind];
  const hpBase = rngInt(rng, def.hp[0], def.hp[1]);
  const hp = hpBase + (stage - 1) * 3;
  return {
    kind,
    name: def.name,
    glyph: def.glyph,
    color: def.color,
    hp,
    maxHp: hp,
    block: 0,
    burn: 0,
    weak: 0,
    strength: 0,
    elite: !!def.elite,
    boss: !!def.boss,
    intent: null,
    lastMove: null,
  };
}

// Pick an intent for one enemy, avoiding repeating the same move twice.
export function pickIntent(enemy, rng) {
  const def = ENEMY_DEFS[enemy.kind];
  const options = def.moves.filter((m) => m !== enemy.lastMove || def.moves.length === 1);
  const move = rngWeighted(rng, options.length > 0 ? options : def.moves);
  enemy.lastMove = move;
  enemy.intent = describeIntent(enemy, move);
  return enemy.intent;
}

// Turn a move into the intent the player sees: { kind, label, value }.
export function describeIntent(enemy, move) {
  const str = enemy.strength ?? 0;
  switch (move.kind) {
    case 'attack': {
      const dmg = Math.max(0, move.dmg + str - (enemy.weak ? Math.floor((move.dmg + str) * 0.25) : 0));
      return { kind: 'attack', label: `Attack ${dmg}`, value: dmg, move };
    }
    case 'attackBurn': {
      const dmg = Math.max(0, move.dmg + str - (enemy.weak ? Math.floor((move.dmg + str) * 0.25) : 0));
      return { kind: 'attackBurn', label: `Attack ${dmg} + ${move.burn} Burn`, value: dmg, move };
    }
    case 'block':
      return { kind: 'block', label: `Block ${move.amount}`, value: move.amount, move };
    case 'buff':
      return { kind: 'buff', label: `+${move.strength} Strength`, value: move.strength, move };
    case 'weak':
      return { kind: 'weak', label: `Weaken ${move.amount}`, value: move.amount, move };
    case 'burn':
      return { kind: 'burn', label: `Ignite ${move.amount}`, value: move.amount, move };
    default:
      return { kind: 'attack', label: 'Attack 0', value: 0, move };
  }
}

// Run one enemy's intent against the player. Returns a log line.
export function enemyAct(state, enemy) {
  const intent = enemy.intent;
  if (!intent || enemy.hp <= 0) return '';
  const move = intent.move;
  const p = state.player;
  let log = '';
  switch (move.kind) {
    case 'attack':
    case 'attackBurn': {
      let dmg = move.dmg + (enemy.strength ?? 0);
      if (enemy.weak > 0) dmg = Math.max(0, dmg - Math.floor(dmg * 0.25));
      const dealt = dealDamage(p, dmg);
      log = `${enemy.name} attacks for ${dealt}.`;
      // Thorns reflect back at the attacker.
      const thorns = p.thorns ?? 0;
      if (thorns > 0 && dealt > 0) {
        dealDamage(enemy, thorns);
        log += ` Thorns bite back ${thorns}.`;
      }
      if (move.kind === 'attackBurn') {
        p.burn = (p.burn ?? 0) + move.burn;
        log += ` You are Burning (${p.burn}).`;
      }
      break;
    }
    case 'block':
      enemy.block = (enemy.block ?? 0) + move.amount;
      log = `${enemy.name} raises ${move.amount} Block.`;
      break;
    case 'buff':
      enemy.strength = (enemy.strength ?? 0) + move.strength;
      log = `${enemy.name} grows stronger (+${move.strength}).`;
      break;
    case 'weak':
      p.weak = (p.weak ?? 0) + move.amount;
      log = `${enemy.name} weakens you.`;
      break;
    case 'burn':
      p.burn = (p.burn ?? 0) + move.amount;
      log = `${enemy.name} ignites you (${move.amount} Burn).`;
      break;
    default:
      break;
  }
  return log;
}

// End of the enemies' turn: burn ticks on every living enemy.
export function endEnemyTurn(state) {
  const lines = [];
  for (const e of state.enemies) {
    if (e.hp <= 0) continue;
    const dealt = tickBurn(e);
    if (dealt > 0) lines.push(`${e.name} burns for ${dealt}.`);
  }
  return lines;
}
