import { afterEach, describe, expect, it, vi } from 'vitest';
import { KING_BEHINMOS, monsterAI } from '../monsters.js';
import { genDungeon } from '../dungeon.js';
import { castMeteor, advanceMeteors, drawMeteorWarnings } from '../meteor.js';
import { resolveTurnHazards } from '../turnHazards.js';
import { runMonsterAttackPhase } from '../monsterAttackPhase.js';
import { monsterBodiesOverlap, monsterOccupiesCell } from '../monsterGeometry.js';
import { getMonsterDescription, getMonsterEncyclopediaEntry } from '../monsterEncyclopedia.js';
import { saveGameState, loadGameState } from '../GameSave.js';
import { TILE_NAMES, TILE_RENDER } from '../render.js';
import { MONSTER_SHEET_MAP, DAWNLIKE_FALLBACKS } from '../tilesetMap.js';
import { MW, MH, T } from '../utils.js';
import { makeEmptyDg, makePlayer } from './helpers.js';

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
function setup(overrides = {}) {
  const boss={...KING_BEHINMOS,id:'king',x:10,y:10,maxHp:950,aware:true,alwaysUseSpecial:true,lastPx:5,lastPy:10,dir:{x:0,y:0},...overrides};
  const player=makePlayer({x:5,y:10,hp:200,maxHp:200,exp:0,atk:10,weapon:{ability:'magic_power_2'}});
  const visible=Array.from({length:MH},()=>Array(MW).fill(true));
  const dungeon=makeEmptyDg({depth:24,monsters:[boss],rooms:[{x:1,y:1,w:20,h:20}],visible,explored:visible.map(row=>[...row])});
  return {boss,player,dungeon,messages:[]};
}
function hazards(s,opts={}) {
  resolveTurnHazards({dungeon:s.dungeon},s.player,s.messages,{
    hasRingEffect:()=>false,doExplosion:()=>{},runMineExplosion:()=>{},doTimeBombExplosion:()=>{},
    fireTrapPlayer:()=>{},getItemName:item=>item.name,lu:()=>{},...opts,
  });
}
function attack(s,actions=1) {
  s.boss.turnAttacks=0;
  runMonsterAttackPhase(s.dungeon,s.player,s.messages,{moveMons:(dg,p,ml)=>{
    for(let i=0;i<actions;i++) monsterAI(s.boss,dg,p,ml,{attackOnly:true,luFn:()=>{}});
  }});
}
describe('上級20階のキングベヒんもス',()=>{
  it('上級20階だけを置換し、取り巻きを巨大な体の外へ置く',()=>{
    for(let i=0;i<12;i++) {
      const dg=genDungeon(19,'advanced'), boss=dg.monsters.find(mon=>mon.isBoss);
      expect(boss.baseKind).toBe('boss_kingbehinmos'); expect(boss.bodySize).toBe(3);
      for(const other of dg.monsters.filter(mon=>mon!==boss)) expect(monsterBodiesOverlap(boss,other)).toBe(false);
      expect(monsterOccupiesCell(boss,dg.suX,dg.suY)).toBe(false);
    }
    expect(genDungeon(19,'legend').monsters.find(mon=>mon.isBoss).baseKind).toBe('boss_gwen_veteran');
    expect(genDungeon(24,'advanced').monsters.find(mon=>mon.isBoss).baseKind).toBe('boss_ohplenty');
  });
  it('図鑑・全スタイルのタイル定義から専用ボスを参照できる',()=>{
    expect(getMonsterEncyclopediaEntry(KING_BEHINMOS.name)).toBe(KING_BEHINMOS);
    expect(getMonsterDescription(KING_BEHINMOS.name)).toContain('メテオ');
    expect(getMonsterDescription(KING_BEHINMOS.name)).toContain('予兆');
    expect(TILE_NAMES[224]).toBe('king_behinmos'); expect(TILE_RENDER[224].ch).toBe('B');
    expect(MONSTER_SHEET_MAP[224]).toBeDefined(); expect(DAWNLIKE_FALLBACKS[224]).toBe(99);
  });
  it('実際の敵攻撃で詠唱し、次の2回目のフロア拍で着弾する',()=>{
    const s=setup();
    monsterAI(s.boss,s.dungeon,s.player,s.messages,{moveOnly:true});
    expect([s.boss.x,s.boss.y]).toEqual([10,10]);
    expect(s.dungeon.pendingMeteors||[]).toEqual([]);
    hazards(s); attack(s,3);
    expect(s.dungeon.pendingMeteors).toHaveLength(1);
    expect(s.dungeon.pendingMeteors[0].turnsLeft).toBe(2); expect(s.player.hp).toBe(200);
    hazards(s); attack(s,3); expect(s.dungeon.pendingMeteors[0].turnsLeft).toBe(1); expect(s.player.hp).toBe(200);
    hazards(s); expect(s.dungeon.pendingMeteors).toEqual([]); expect(s.player.hp).toBe(52);
    expect(s.messages.filter(m=>m.includes('着弾した'))).toHaveLength(1);
  });
  it('詠唱時にHPが半分未満なら1ターン後に着弾し、半分ちょうどなら2ターン後のまま',()=>{
    const wounded=setup({hp:474});
    attack(wounded);
    expect(wounded.dungeon.pendingMeteors[0].turnsLeft).toBe(1);
    expect(wounded.messages.at(-1)).toBe('キングベヒんもスはメテオの構えをとった！');
    hazards(wounded);
    expect(wounded.dungeon.pendingMeteors).toEqual([]);
    expect(wounded.player.hp).toBe(52);

    const half=setup({hp:475});
    attack(half);
    expect(half.dungeon.pendingMeteors[0].turnsLeft).toBe(2);
    expect(half.messages.at(-1)).toBe('キングベヒんもスはメテオの構えをとった！');
  });
  it('プレイヤーが移動しても予兆は追わず、2歩で範囲の外へ逃げられる',()=>{
    const s=setup(); attack(s);
    s.player.x=4; hazards(s); s.player.x=3; hazards(s);
    expect(s.player.hp).toBe(200); expect(s.dungeon.pendingMeteors).toEqual([]);
  });
  it('倍速の追加拍と時間停止中は進まず、2拍経過なら2拍を進める',()=>{
    const s=setup(); attack(s);
    hazards(s,{tickTimedEffects:false}); expect(s.dungeon.pendingMeteors[0].turnsLeft).toBe(2);
    s.dungeon.timeStopTurns=3; hazards(s); expect(s.dungeon.pendingMeteors[0].turnsLeft).toBe(2);
    s.dungeon.timeStopTurns=0; hazards(s,{worldTicks:2}); expect(s.player.hp).toBe(52);
    expect(s.boss.meteorCooldown).toBe(2);
  });
  it('再詠唱は最短4拍後で、途中に同じ敵の予兆を重ねない',()=>{
    const s=setup(); attack(s);
    for(let i=0;i<3;i++) { s.player.x=3; hazards(s); attack(s); }
    expect(s.dungeon.pendingMeteors).toEqual([]);
    hazards(s); attack(s); expect(s.dungeon.pendingMeteors).toHaveLength(1);
    expect(s.messages.filter(m=>m.includes('メテオの構えをとった'))).toHaveLength(2);
  });
  it.each([{sealed:true},{attackSealTurns:5},{sleepTurns:5},{paralyzed:true},{knockdownTurns:3},{confusedTurns:5},{blind:true,blindTurns:5},{bewitched:true,bewitchedTurns:5}])('行動不能・封印中に詠唱しない: %j',status=>{
    const s=setup(status); attack(s); expect(s.dungeon.pendingMeteors||[]).toEqual([]);
  });
  it('魔封じの部屋では詠唱せず、詠唱後の魔封じは着弾ダメージを防ぐ',()=>{
    const s=setup(); s.dungeon.pentacles=[{kind:'magic_seal',x:3,y:3}];
    attack(s); expect(s.dungeon.pendingMeteors||[]).toEqual([]);
    s.dungeon.pentacles=[]; attack(s); s.dungeon.pentacles=[{kind:'magic_seal',x:3,y:3}];
    hazards(s,{worldTicks:2}); expect(s.player.hp).toBe(200);
  });
  it.each([[2,4],[3,9]])('範囲の巨大敵%sは%s回被弾し、プレイヤー武器倍率を受けない', (size,hits)=>{
    const s=setup(); const victim={id:'victim',name:'巨大取り巻き',x:size===3?5:4,y:size===3?10:9,hp:2000,maxHp:2000,bodySize:size,def:0};
    s.player.x=3; s.dungeon.monsters.push(victim);
    castMeteor(s.boss,s.dungeon,{x:5,y:10},s.messages); hazards(s,{worldTicks:2});
    expect(victim.hp).toBe(2000-148*hits);
  });
  it('生存中の詠唱者の撃破扱いになり、経験値をプレイヤーへ与えない',()=>{
    const s=setup(), victim={id:'victim',name:'取り巻き',x:5,y:10,hp:1,maxHp:1,exp:20};
    s.dungeon.monsters.push(victim); s.player.x=3;
    castMeteor(s.boss,s.dungeon,{x:5,y:10},s.messages); hazards(s,{worldTicks:2});
    expect(s.dungeon.monsters).not.toContain(victim); expect(s.player.exp).toBe(0); expect(s.boss.overBoost).toBe(1.2);
    expect(s.boss.atk).toBe(89);
    expect(s.boss.bodySize).toBe(3);
  });
  it('詠唱者が倒れても着弾し、撃破をプレイヤーへ付け替えない',()=>{
    const s=setup(), victim={id:'victim',name:'取り巻き',x:5,y:10,hp:1,maxHp:1,exp:20};
    s.dungeon.monsters.push(victim); attack(s);
    s.dungeon.monsters=s.dungeon.monsters.filter(m=>m!==s.boss); s.boss.hp=0; s.player.x=3;
    hazards(s,{worldTicks:2}); expect(s.dungeon.monsters).toEqual([]); expect(s.player.exp).toBe(0);
  });
  it('キング本人はメテオが無効で、着弾範囲の壁・魔方陣だけ壊す',()=>{
    const s=setup(), item={id:'item',name:'道具',x:10,y:10}, embedded={id:'embedded',name:'壁内の道具',x:9,y:9,wallEmbedded:true};
    s.dungeon.items.push(item,embedded);
    const impactCircle={kind:'sanctuary',name:'聖域の魔方陣',x:9,y:9};
    const distantCircle={kind:'sanctuary',name:'遠い魔方陣',x:15,y:15};
    s.dungeon.pentacles=[impactCircle,distantCircle];
    s.dungeon.map[9][9]=T.WALL;
    s.dungeon.map[15][15]=T.WALL;
    vi.spyOn(Math,'random').mockReturnValue(0.99);
    castMeteor(s.boss,s.dungeon,{x:10,y:10},s.messages); hazards(s,{worldTicks:2});
    expect(s.boss.hp).toBe(950); expect(s.dungeon.items).toEqual([item,embedded]);
    expect(embedded.wallEmbedded).toBeUndefined(); expect(embedded.discovered).toBe(true);
    expect(s.dungeon.map[9][9]).toBe(T.FLOOR); expect(s.dungeon.map[15][15]).toBe(T.WALL);
    expect(s.dungeon.pentacles).toEqual([distantCircle]);
    expect(s.messages.filter(m=>m.includes('にはメテオが効かなかった'))).toHaveLength(1);
  });
  it('バリアは1マス分だけ防ぎ、魔法無効にはダメージを与えない',()=>{
    const s=setup(), victim={id:'v',name:'巨体',x:5,y:10,hp:2000,maxHp:2000,bodySize:3,barrier:true};
    s.dungeon.monsters.push(victim); s.player.x=3; castMeteor(s.boss,s.dungeon,{x:5,y:10},s.messages);
    hazards(s,{worldTicks:2}); expect(victim.hp).toBe(816); expect(victim.barrier).toBeFalsy();
    victim.magicImmune=true; s.boss.meteorCooldown=0; castMeteor(s.boss,s.dungeon,{x:5,y:10},s.messages);
    hazards(s,{worldTicks:2}); expect(victim.hp).toBe(816);
  });
  it('敵の致死ダメージとして処理し、満タンからのメテオを1HPに保護しない',()=>{
    const s=setup(); s.player.hp=50; s.player.maxHp=50; attack(s); hazards(s,{worldTicks:2}); expect(s.player.hp).toBeLessThanOrEqual(0);
  });
  it('セーブ後も体の大きさと予兆の残り1拍を保持する',async ()=>{
    vi.stubGlobal('localStorage',{data:{},setItem(k,v){this.data[k]=v},getItem(k){return this.data[k]??null}});
    const s=setup(); attack(s); hazards(s);
    expect(await saveGameState({player:s.player,dungeon:s.dungeon,floors:{},dungeonType:'advanced'},[],{},null)).toBe(true);
    const loaded=await loadGameState(); expect(loaded.dungeon.monsters[0].bodySize).toBe(3);
    expect(loaded.dungeon.pendingMeteors[0]).toMatchObject({x:5,y:10,turnsLeft:1});
    advanceMeteors(loaded.dungeon,loaded.player,[],()=>{}); expect(loaded.player.hp).toBe(52);
  });
  it('防御40のメテオは通常防御計算でプレイヤー47・敵47ダメージになる',()=>{
    const s=setup(), victim={id:'v',name:'敵',x:6,y:10,hp:200,maxHp:200,def:40};
    s.player.def=40; s.dungeon.monsters.push(victim); attack(s); hazards(s,{worldTicks:2});
    expect(s.player.hp).toBe(153); expect(victim.hp).toBe(153);
  });
  it('呪い魔封じはメテオの防御軽減後のダメージを2倍にする',()=>{
    const s=setup(); s.player.def=40; s.dungeon.pentacles=[{kind:'magic_seal',cursed:true,x:3,y:3}];
    attack(s); hazards(s,{worldTicks:2}); expect(s.player.hp).toBe(106);
  });
  it('ダストストームは本体の外周で1体につき1回だけ当たり、キングへは当たらない',()=>{
    vi.spyOn(Math,'random').mockReturnValue(0);
    const s=setup({_kingDustStormReady:true}); s.player.x=8;
    const giant={id:'outside',name:'巨大敵',bodySize:2,x:12,y:10,hp:500,maxHp:500,def:0};
    const outside={id:'far',name:'範囲外',x:14,y:10,hp:100,maxHp:100};
    s.dungeon.monsters.push(giant,outside); attack(s);
    expect(s.boss.hp).toBe(950); expect(outside.hp).toBe(100);
    expect(s.messages.filter(m=>m.includes('ダストストームが巨大敵に命中'))).toHaveLength(1);
    expect(giant.hp).toBeLessThan(500); expect(giant.darknessTurns).toBeGreaterThan(0);
  });
  it('赤い予兆を見える9マスに描き、残りターンを表示する',()=>{
    const s=setup(); attack(s);
    const ctx=Object.fromEntries(['save','restore','fillRect','strokeRect','fillText','strokeText'].map(k=>[k,vi.fn()]));
    drawMeteorWarnings(ctx,s.dungeon,0,0,16);
    expect(ctx.fillRect).toHaveBeenCalledTimes(9); expect(ctx.fillText).toHaveBeenCalledWith('2',88,168);
    s.dungeon.visible[10][5]=false; ctx.fillRect.mockClear(); hazards(s); drawMeteorWarnings(ctx,s.dungeon,0,0,16);
    expect(ctx.fillRect).toHaveBeenCalledTimes(8); expect(ctx.fillText).toHaveBeenCalledWith('1',72,168);
  });
  it('ダストストームで他モンスターを倒した時に撃破処理が1回だけ実行される',()=>{
    vi.spyOn(Math,'random').mockReturnValue(0);
    const s=setup({_kingDustStormReady:true}); s.player.x=8;
    const weak={id:'weak',name:'スライム',x:12,y:10,hp:1,maxHp:1,def:0,exp:5};
    s.dungeon.monsters.push(weak); attack(s);
    expect(s.dungeon.monsters).not.toContain(weak);
    expect(s.messages.filter(m=>m.includes('スライムはキングベヒんもスに倒された'))).toHaveLength(1);
  });
});
