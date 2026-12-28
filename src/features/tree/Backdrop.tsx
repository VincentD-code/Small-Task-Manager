import { useEffect, useState } from 'react'
import { growthPointsFor } from '../../engine/fruits'
import { sceneFor, scenePhase } from '../../engine/pixel/scenery'
import { isOverdue } from '../../domain/task-dates'
import { isBrightSky, localHour, SKY_BACKGROUND, skyPhase } from '../../domain/sky'
import { wiltLevel } from '../../domain/wilt'
import { lightSignFor, readLightDir, readSkyPref, readTaskwoodFlag, readWeatherPref } from '../../platform/flags'
import { useFruitStore } from '../../state/fruitStore'
import { useTaskStore } from '../../state/taskStore'
import { useTreeGrowthStore } from '../../state/treeGrowthStore'
import { PixelTreeCanvas } from './PixelTreeCanvas'
import { WeatherLayer } from './WeatherLayer'
import { useFocusBud } from './use-focus-bud'

const readPhase = () => skyPhase(readSkyPref(), localHour(Date.now()))

/**
 * The season's tree in its world, behind every screen but the Tree tab. It
 * is the live one: a finished task's fruit roots here while you watch. On
 * wide windows the canvas is wider than the window, which puts the tree
 * beside the content instead of behind it. Decorative only.
 */
export default function Backdrop() {
  const tree = useTreeGrowthStore((s) => s.tree)
  const carry = useTreeGrowthStore((s) => s.carryPoints)
  const scene = useTreeGrowthStore((s) => s.scene)
  const fruits = useFruitStore((s) => s.fruits)
  const overdue = useTaskStore((s) => s.tasks.filter((t) => isOverdue(t)).length)
  const bud = useFocusBud()
  const points = growthPointsFor(fruits, carry)
  const [phase, setPhase] = useState(readPhase)

  useEffect(() => {
    const id = setInterval(() => setPhase(readPhase()), 60_000)
    return () => clearInterval(id)
  }, [])
  // Plants the first seed, like the Tree tab does.
  useEffect(() => {
    useTreeGrowthStore.getState().grow(points)
  }, [points])

  return (
    <div aria-hidden="true" className="backdrop absolute inset-0 overflow-hidden" style={{ background: SKY_BACKGROUND[phase] }}>
      <div className="absolute inset-y-0 left-0 w-full lg:w-[145%]">
        {tree && (
          <PixelTreeCanvas
            species={tree.species}
            seed={tree.seed}
            points={Math.min(100, Math.max(points, tree.grownPoints))}
            fruits={fruits}
            carry={carry}
            taskwood={readTaskwoodFlag()}
            lightSign={lightSignFor(readLightDir())}
            wilt={wiltLevel(overdue)}
            scene={scene}
            phase={phase}
            bud={bud}
            remember
            calm
          />
        )}
      </div>
      <WeatherLayer pref={sceneFor(scene).always === undefined ? readWeatherPref() : 'off'} seed={tree?.seed ?? 1} bright={isBrightSky(scenePhase(scene, phase))} />
      <div className="backdrop-shade absolute inset-0" />
    </div>
  )
}
