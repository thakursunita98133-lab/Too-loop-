import type { CharacterAccessory, CharacterArchetype } from '../types/studio';

interface CharacterAvatarBadgeProps {
  archetype: CharacterArchetype;
  skinColor: string;
  hairColor: string;
  outfitColor: string;
  accessory?: CharacterAccessory;
  size?: number;
}

export function CharacterAvatarBadge({
  archetype,
  skinColor,
  hairColor,
  outfitColor,
  accessory = 'none',
  size = 36,
}: CharacterAvatarBadgeProps) {
  const isRobot = archetype === 'robot';
  const isLion = archetype === 'lion';
  const isGirl = archetype === 'girl';
  const isGrandma = archetype === 'grandma';
  const isWoman = archetype === 'woman';
  const isElder = archetype === 'elder';
  const isMan = archetype === 'man';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className="shrink-0 rounded-lg bg-[#090D16] border border-white/[0.08]"
    >
      {/* Shoulders / Outfit */}
      <path d="M6 40C6 31.5 12 27 20 27C28 27 34 31.5 34 40H6Z" fill={outfitColor} />

      {/* Hair back / Mane */}
      {isLion && <circle cx="20" cy="18" r="12.5" fill={hairColor} />}
      {isGirl && (
        <>
          <circle cx="9.5" cy="17" r="3.5" fill={hairColor} />
          <circle cx="30.5" cy="17" r="3.5" fill={hairColor} />
        </>
      )}
      {isWoman && <path d="M9 19C9 10 31 10 31 19V25H9V19Z" fill={hairColor} />}
      {isGrandma && <circle cx="20" cy="7.5" r="4.5" fill={hairColor} />}

      {/* Ears */}
      {isLion ? (
        <>
          <circle cx="11" cy="10.5" r="3.2" fill={skinColor} />
          <circle cx="29" cy="10.5" r="3.2" fill={skinColor} />
        </>
      ) : !isRobot ? (
        <>
          <circle cx="10.5" cy="19" r="2.3" fill={skinColor} />
          <circle cx="29.5" cy="19" r="2.3" fill={skinColor} />
        </>
      ) : null}

      {/* Head */}
      {isRobot ? (
        <>
          <line x1="20" y1="5" x2="20" y2="10" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" />
          <circle cx="20" cy="4.5" r="2" fill="#F59E0B" />
          <rect x="10.5" y="10" width="19" height="17" rx="4.5" fill={skinColor} stroke="#475569" strokeWidth="1.2" />
          <rect x="13" y="15" width="14" height="5.5" rx="2.5" fill="#0F172A" />
          <circle cx="16.5" cy="17.8" r="1.4" fill="#38BDF8" />
          <circle cx="23.5" cy="17.8" r="1.4" fill="#38BDF8" />
          <line x1="16" y1="23.5" x2="24" y2="23.5" stroke="#38BDF8" strokeWidth="1.5" strokeLinecap="round" />
        </>
      ) : (
        <>
          <circle cx="20" cy="18.5" r="9.5" fill={skinColor} />

          {/* Top Hair */}
          {!isLion && (
            <path
              d="M10.8 16.5C11.4 10.5 16.2 8.5 20.5 8.5C25.2 8.5 29.1 11.4 29.2 16.5C26.4 13.8 23.2 12.8 20 13.2C16.6 13.6 13.2 14.3 10.8 16.5Z"
              fill={hairColor}
            />
          )}

          {/* Eyes */}
          <circle cx="16.6" cy="18.2" r="1.35" fill="#0F172A" />
          <circle cx="23.4" cy="18.2" r="1.35" fill="#0F172A" />
          <circle cx="17.1" cy="17.7" r="0.45" fill="#FFFFFF" />
          <circle cx="23.9" cy="17.7" r="0.45" fill="#FFFFFF" />

          {/* Bindi for Indian Saas / Dadi / Woman */}
          {(isWoman || isGrandma) && <circle cx="20" cy="15.2" r="0.95" fill="#EF4444" />}

          {/* Mustache for Elder / Man */}
          {(isElder || isMan) && (
            <path
              d="M15.6 22C17.2 20.6 19 20.8 20 21.5C21 20.8 22.8 20.6 24.4 22"
              stroke={hairColor}
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          )}

          {/* Smile */}
          <path
            d="M17 22.8C18.4 24.2 21.6 24.2 23 22.8"
            stroke="#7C2D12"
            strokeWidth="1.35"
            strokeLinecap="round"
          />

          {/* Accessories */}
          {accessory === 'glasses' && (
            <g stroke="#F8FAFC" strokeWidth="1.2">
              <circle cx="16.6" cy="18.2" r="2.7" fill="none" />
              <circle cx="23.4" cy="18.2" r="2.7" fill="none" />
              <line x1="19.3" y1="18.2" x2="20.7" y2="18.2" />
            </g>
          )}
          {accessory === 'cap' && (
            <path d="M11 13.2C12.5 8.8 27.5 8.8 29 13.2H32.5V14.8H11V13.2Z" fill="#EF4444" />
          )}
          {accessory === 'crown' && (
            <path d="M14 10.5L15.5 6L20 8.5L24.5 6L26 10.5H14Z" fill="#F59E0B" />
          )}
          {accessory === 'bow' && (
            <circle cx="26.5" cy="10.5" r="2.3" fill="#EC4899" />
          )}
          {accessory === 'headband' && (
            <path d="M11.5 14.5C15 11.8 25 11.8 28.5 14.5" stroke="#F59E0B" strokeWidth="2.2" strokeLinecap="round" />
          )}
        </>
      )}
    </svg>
  );
}
