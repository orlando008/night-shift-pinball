import { Machine } from './physics.ts'
import { radius, shooterWallX } from './table.ts'

export class TableGame {
  readonly machine = new Machine('table')
  private clearedShooter = false

  get ballNumber() {
    return Math.min(3, this.machine.drains + 1)
  }

  get state() {
    if (this.machine.drains >= 3) return 'Game over'
    if (this.machine.returning) return 'Ball drained'
    return this.clearedShooter ? 'In play' : 'Ready to launch'
  }

  step() {
    if (this.state === 'Game over') return []
    const events = this.machine.step()
    if (this.machine.returning) this.clearedShooter = false
    else if (this.machine.ball.translation().x < shooterWallX - radius) this.clearedShooter = true
    return events
  }

  restart() {
    this.machine.drains = 0
    this.machine.mechanisms.loops = 0
    this.machine.serve()
    this.clearedShooter = false
  }
}
