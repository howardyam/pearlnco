import { RewardsResult } from '../lib/api'
import { Modal } from './Modal'

interface RewardModalProps {
  rewards: RewardsResult
  onClose: () => void
}

function formatRewardLine(name: string): string {
  const lower = name.trim().charAt(0).toLowerCase() + name.trim().slice(1)
  return `You got ${lower}!`
}

export function RewardModal({ rewards, onClose }: RewardModalProps) {
  const hasGiven = rewards.given.length > 0
  const title = hasGiven ? 'Reward unlocked!' : 'Reward update'

  return (
    <Modal title={title} onClose={onClose} closeLabel="Got it">
      {rewards.given.map((item) => (
        <p key={item.id} className="reward-highlight">
          {formatRewardLine(item.name)}
        </p>
      ))}
      {rewards.given.length > 0 && (
        <p className="body-text">
          Show this reward in-store on your next Pearl &amp; Co. order.
        </p>
      )}
      {rewards.gone.length > 0 && (
        <p className="body-text">
          All free toppings have been claimed — thanks for checking in!
        </p>
      )}
    </Modal>
  )
}
