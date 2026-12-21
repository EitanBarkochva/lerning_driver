import { Lock, ShoppingCart, Wallet } from 'lucide-react';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { career, RANKS, VEHICLE_PRICES } from '../../career/Career';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CarModel } from '../../game/vehicles/CarModel';
import { CAR_COLORS, VEHICLES } from '../../game/vehicles/VehicleSpecs';
import type { CarColorId, GameSettings, VehicleId } from '../../types';
import { Bar, Label, ScreenShell } from '../common/ui';

/**
 * CarPreview — תצוגה תלת-ממדית מסתובבת של הרכב שנבחר.
 * משתמש באותה מחלקת CarModel שבמשחק עצמו.
 */
function CarPreview({ vehicle, color }: { vehicle: VehicleId; color: CarColorId }) {
  const host = useRef<HTMLDivElement>(null);
  const stage = useRef<{ scene: THREE.Scene; car: CarModel | null } | null>(null);

  // יצירת הבמה פעם אחת
  useEffect(() => {
    const el = host.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.toneMapping = THREE.AgXToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    // "סטודיו" צילום: מפת סביבה של חדר מואר — הצבע והלכה של הרכב מקבלים השתקפויות אמיתיות
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
    pmrem.dispose();
    scene.environment = envTex;
    scene.environmentIntensity = 0.8;
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    camera.position.set(7.5, 3.2, 7.5);
    camera.lookAt(0, 0.7, 0);
    scene.add(new THREE.HemisphereLight(0xe6e9ec, 0x2a2b2e, 0.4));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(5, 8, 4);
    key.castShadow = true;
    key.shadow.radius = 6;
    key.shadow.mapSize.set(1024, 1024);
    scene.add(key);
    // רצפת סטודיו: בטון מוחלק מעט מבריק
    const floor = new THREE.Mesh(new THREE.CircleGeometry(4.2, 64), new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.35, metalness: 0 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);
    stage.current = { scene, car: null };

    let frame = 0;
    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    const tick = () => {
      frame = requestAnimationFrame(tick);
      const car = stage.current?.car;
      if (car) car.root.rotation.y += 0.006;
      renderer.render(scene, camera);
    };
    tick();
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      stage.current?.car?.dispose();
      envTex.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  // החלפת רכב/צבע
  useEffect(() => {
    const s = stage.current;
    if (!s) return;
    const prevYaw = s.car?.root.rotation.y ?? -0.6;
    s.car?.dispose();
    const car = new CarModel(VEHICLES[vehicle], CAR_COLORS[color].hex);
    car.root.rotation.y = prevYaw;
    car.root.traverse((o) => (o.castShadow = true));
    s.scene.add(car.root);
    s.car = car;
  }, [vehicle, color]);

  return <div ref={host} className="h-full w-full" />;
}

/**
 * GarageScreen — בחירת רכב וצבע, עם נתונים טכניים.
 */
export function GarageScreen({ settings, setSettings, onExit }: { settings: GameSettings; setSettings: (p: Partial<GameSettings>) => void; onExit: () => void }) {
  const cs = useSyncExternalStore(career.subscribe, () => career.state);
  const spec = VEHICLES[settings.vehicle];
  const owned = cs.ownedVehicles.includes(settings.vehicle);
  const price = VEHICLE_PRICES[settings.vehicle];
  const stats = [
    ['מהירות מרבית', spec.maxSpeedKmh, 260, `${spec.maxSpeedKmh} קמ״ש`],
    ['תאוצה', spec.accel, 7, `${spec.accel} מ׳/ש²`],
    ['בלימה', spec.brake, 11, `${spec.brake} מ׳/ש²`],
    ['אחיזה', spec.grip, 1.3, `${Math.round(spec.grip * 100)}%`],
    ['אורך', spec.length, 6, `${spec.length} מ׳`],
  ] as const;

  return (
    <ScreenShell
      title="המוסך"
      subtitle="קונים רכבים בכסף שמרוויחים בעבודות — לכל רכב פיזיקה משלו"
      onBack={onExit}
      actions={
        <div className="flex items-center gap-2 rounded-xl bg-emerald-500/10 px-3 py-2 font-bold text-emerald-300">
          <Wallet size={18} /> <span className="num">₪{cs.money.toLocaleString('he-IL')}</span>
        </div>
      }
    >
      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <div className="card relative h-[340px] overflow-hidden sm:h-[420px]">
          <CarPreview vehicle={settings.vehicle} color={settings.color} />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-5">
            <div className="font-display text-2xl font-bold text-white">{spec.nameHe}</div>
            <div className="text-sm text-slate-300">{spec.descHe}</div>
          </div>
        </div>

        <div className="card p-5">
          <Label>רכב</Label>
          <div className="mb-5 grid grid-cols-2 gap-2">
            {Object.values(VEHICLES).map((v) => (
              <button
                key={v.id}
                onClick={() => setSettings({ vehicle: v.id })}
                className={`rounded-xl border p-3 text-right transition ${settings.vehicle === v.id ? 'border-brand bg-brand/10' : 'border-white/10 hover:border-white/25'}`}
              >
                <div className="flex items-center gap-1 text-sm font-bold text-white">
                  {!cs.ownedVehicles.includes(v.id) && <Lock size={12} className="text-slate-500" />}
                  {v.nameHe}
                </div>
                <div className="text-[11px] text-slate-400">
                  {cs.ownedVehicles.includes(v.id) ? 'שלך' : `₪${VEHICLE_PRICES[v.id].toLocaleString('he-IL')}`} · {v.maxSpeedKmh} קמ״ש
                </div>
              </button>
            ))}
          </div>

          {!owned && (
            <div className="mb-5 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3">
              <div className="mb-2 text-sm text-amber-100">הרכב הזה עוד לא שלך — עד שתקנה אותו תנהג בהאצ׳בק.</div>
              <button className="btn btn-primary w-full" disabled={cs.money < price} onClick={() => career.buy(settings.vehicle)}>
                <ShoppingCart size={16} /> {cs.money < price ? `חסרים ₪${(price - cs.money).toLocaleString('he-IL')}` : `קנה ב-₪${price.toLocaleString('he-IL')}`}
              </button>
            </div>
          )}

          <Label>צבע</Label>
          <div className="mb-5 flex flex-wrap gap-2">
            {(Object.keys(CAR_COLORS) as CarColorId[]).map((c) => {
              const open = career.colorUnlocked(c);
              const need = RANKS[CAR_COLORS[c].rank ?? 0]?.titleHe;
              return (
                <button
                  key={c}
                  title={open ? CAR_COLORS[c].nameHe : `${CAR_COLORS[c].nameHe} — נפתח בדרגת "${need}"`}
                  disabled={!open}
                  onClick={() => setSettings({ color: c })}
                  className={`relative flex h-9 w-9 items-center justify-center rounded-full border-2 transition ${settings.color === c ? 'scale-110 border-brand' : 'border-white/20'} ${open ? '' : 'cursor-not-allowed opacity-45'}`}
                  style={{ background: `#${CAR_COLORS[c].hex.toString(16).padStart(6, '0')}` }}
                >
                  {!open && <Lock size={13} className="text-white/85" />}
                </button>
              );
            })}
          </div>
          <p className="-mt-3 mb-5 text-[11px] text-slate-400">עיצובים נוספים נפתחים כשעולים בדרגת נהג (נקודות ניסיון על נהיגה בטוחה). נבחר: {CAR_COLORS[settings.color].nameHe}</p>

          <Label>נתונים</Label>
          <div className="space-y-3">
            {stats.map(([label, v, max, text]) => (
              <div key={label}>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="text-slate-300">{label}</span>
                  <span className="num text-slate-400">{text}</span>
                </div>
                <Bar value={v} max={max} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </ScreenShell>
  );
}
