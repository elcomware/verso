import { usePolicy } from '../../app/Policy'
import { getMotionAccess } from '../animation/motionAccess'
import { poseAt, rest, type Pose } from '../animation/poses'
import type { Layer } from '../layers/layers'
import type { ObjectMotion } from '../animation/objectMotion'
import '../video/stage3d/stageControls.css'

const fields = [
  ['x', 'X (%)', 'X (%)', -200, 200, 1],
  ['y', 'Y (%)', 'Y (%)', -200, 200, 1],
  ['angle', 'Rotation', 'Rotation', -720, 720, 1],
  ['scale', 'Scale', 'Échelle', 0.05, 8, 0.05],
  ['opacity', 'Opacity', 'Opacité', 0, 1, 0.01],
] as const
export function PoseTrack({
  layer,
  time,
  duration,
  fr,
  change,
  seek,
}: {
  layer: Layer
  time: number
  duration: number
  fr: boolean
  change: (m: ObjectMotion) => void
  seek: (ms: number) => void
}) {
  const policy = usePolicy()
  const m = layer.motion ?? { interactionType: 'show' },
    keys = m.poses ?? [],
    offset = m.clipOffset ?? 0
  const ms = Math.round(time) + offset
  const current = keys.find((k) => k.ms === ms)
  function save(poses: Pose[], easingCurve = m.easingCurve) {
    const motion = { ...m, easingCurve, poses: poses.length ? poses : undefined }
    if (getMotionAccess({ ...layer, motion }).every((k) => policy.requireAccess(k))) change(motion)
  }
  const others = keys.filter((k) => k !== current)
  return (
    <details className="stage3d-extra">
      <summary>
        {fr ? 'Trajectoire et poses' : 'Motion path & poses'} · {keys.length}
      </summary>
      <div className="model-controls">
        <label>
          {fr ? 'Position de lecture' : 'Playhead'} · {(time / 1000).toFixed(2)} s
          <input
            type="range"
            min={0}
            max={duration - 1}
            value={Math.round(time)}
            onChange={(e) => seek(+e.target.value)}
          />
        </label>
        <div className="stage3d-pair">
          {keys
            .filter((k) => k.ms >= offset && k.ms < offset + duration)
            .map((k) => (
              <button
                type="button"
                key={k.ms}
                aria-pressed={k === current}
                onClick={() => seek(k.ms - offset)}
              >
                {(k.ms - offset) / 1000} s
              </button>
            ))}
        </div>
        {current ? (
          <>
            <div className="stage3d-pair">
              {fields.map(([key, en, label, min, max, step]) => (
                <label key={key}>
                  {fr ? label : en} · {+current[key].toFixed(2)}
                  <input
                    type="range"
                    min={min}
                    max={max}
                    step={step}
                    value={current[key]}
                    onChange={(e) =>
                      save(keys.map((k) => (k === current ? { ...k, [key]: +e.target.value } : k)))
                    }
                  />
                </label>
              ))}
            </div>
            <button type="button" onClick={() => save(others)}>
              {fr ? 'Supprimer la pose' : 'Remove pose'}
            </button>
          </>
        ) : (
          <button
            type="button"
            disabled={keys.length >= 128}
            data-access="motion.keyframe"
            onClick={() =>
              save(
                [...keys, poseAt(keys.length ? keys : [rest], ms, m.easingCurve === 'easeInOutQuad')].sort(
                  (a, b) => a.ms - b.ms,
                ),
              )
            }
          >
            {fr ? 'Ajouter une pose' : 'Add pose'}
          </button>
        )}
        {keys.length > 0 && (
          <label>
            {fr ? 'Interpolation' : 'Easing'}
            <select
              value={m.easingCurve ?? 'linear'}
              onChange={(e) => save(keys, e.target.value as ObjectMotion['easingCurve'])}
            >
              <option value="linear">{fr ? 'Linéaire' : 'Linear'}</option>
              <option value="easeInOutQuad">{fr ? 'Progressive' : 'Ease in-out'}</option>
            </select>
          </label>
        )}
      </div>
    </details>
  )
}
