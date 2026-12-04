import React from 'react';
import { motion } from 'motion/react';
import { SectionId } from '../types';

interface CuteFeatureLogoProps {
  featureId: Exclude<SectionId, 'overview' | 'profile'>;
  className?: string;
}

/**
 * Hand-crafted cute character emblems for each FocusX capability,
 * animated with soft living idle motion on white pastel halos.
 */
export const CuteFeatureLogo: React.FC<CuteFeatureLogoProps> = ({
  featureId,
  className = 'w-16 h-16',
}) => {
  switch (featureId) {
    case 'focus':
      // Cute Pomodoro Sprout-Timer Buddy
      return (
        <motion.svg
          viewBox="0 0 80 80"
          fill="none"
          className={className}
          whileHover={{ rotate: [-2, 4, -2, 0], scale: 1.07 }}
          transition={{ duration: 0.55 }}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="fx-cute-focus-bg" x1="12" y1="10" x2="68" y2="70" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFE4F2" />
              <stop offset="100%" stopColor="#FFD1E6" />
            </linearGradient>
            <linearGradient id="fx-cute-tomato" x1="20" y1="24" x2="60" y2="66" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FF7BB0" />
              <stop offset="100%" stopColor="#E11D6C" />
            </linearGradient>
          </defs>
          <rect x="6" y="6" width="68" height="68" rx="22" fill="url(#fx-cute-focus-bg)" />
          {/* Little sprout leaves */}
          <path d="M40 24C40 17 47 13 52 15C50 21 45 24 40 24Z" fill="#00875E" />
          <path d="M40 24C39 18 33 15 29 17C31 22 35 24 40 24Z" fill="#10B981" />
          {/* Chubby timer body */}
          <circle cx="40" cy="46" r="21" fill="url(#fx-cute-tomato)" />
          <ellipse cx="32" cy="34" rx="6" ry="3.2" transform="rotate(-24 32 34)" fill="white" fillOpacity="0.45" />
          {/* Cute face */}
          <circle cx="33" cy="45" r="2.4" fill="#2A0A1B" />
          <circle cx="47" cy="45" r="2.4" fill="#2A0A1B" />
          <circle cx="32.2" cy="44.2" r="0.85" fill="white" />
          <circle cx="46.2" cy="44.2" r="0.85" fill="white" />
          <ellipse cx="28.5" cy="49.5" rx="3" ry="1.8" fill="#FFC2DE" fillOpacity="0.7" />
          <ellipse cx="51.5" cy="49.5" rx="3" ry="1.8" fill="#FFC2DE" fillOpacity="0.7" />
          <path d="M36.5 50.5C38 53 42 53 43.5 50.5" stroke="#2A0A1B" strokeWidth="2.1" strokeLinecap="round" />
        </motion.svg>
      );

    case 'tasks':
      // Cute Smiling Checklist Spark Buddy
      return (
        <motion.svg
          viewBox="0 0 80 80"
          fill="none"
          className={className}
          whileHover={{ y: -4, scale: 1.07 }}
          transition={{ duration: 0.45 }}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="fx-cute-tasks-bg" x1="8" y1="8" x2="72" y2="72" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#D1FAE5" />
              <stop offset="100%" stopColor="#A7F3D0" />
            </linearGradient>
          </defs>
          <rect x="6" y="6" width="68" height="68" rx="22" fill="url(#fx-cute-tasks-bg)" />
          {/* Mini clipboard */}
          <rect x="21" y="21" width="38" height="44" rx="11" fill="#FFFFFF" stroke="#006948" strokeWidth="2.4" />
          <rect x="31" y="16" width="18" height="9" rx="4.5" fill="#006948" />
          {/* Cute eyes + smile */}
          <circle cx="34" cy="37" r="2.2" fill="#064E3B" />
          <circle cx="46" cy="37" r="2.2" fill="#064E3B" />
          <circle cx="33.3" cy="36.3" r="0.8" fill="white" />
          <circle cx="45.3" cy="36.3" r="0.8" fill="white" />
          <ellipse cx="29.5" cy="40.5" rx="2.6" ry="1.5" fill="#F9A8D4" fillOpacity="0.8" />
          <ellipse cx="50.5" cy="40.5" rx="2.6" ry="1.5" fill="#F9A8D4" fillOpacity="0.8" />
          <path d="M37 41.5C38.5 43.5 41.5 43.5 43 41.5" stroke="#064E3B" strokeWidth="2" strokeLinecap="round" />
          {/* Happy check badge */}
          <circle cx="53" cy="54" r="9.5" fill="#006948" />
          <path d="M49 54L51.8 56.8L57.2 51.2" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          {/* Floating dust sparkles */}
          <circle cx="62" cy="23" r="2.4" fill="#10B981" />
          <circle cx="65" cy="30" r="1.4" fill="#F472B6" />
        </motion.svg>
      );

    case 'reading':
      // Cute Cozy Open-Book Owl / Ribbon Buddy
      return (
        <motion.svg
          viewBox="0 0 80 80"
          fill="none"
          className={className}
          whileHover={{ rotate: [0, -4, 3, 0], scale: 1.07 }}
          transition={{ duration: 0.55 }}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="fx-cute-read-bg" x1="8" y1="8" x2="72" y2="72" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FEF3C7" />
              <stop offset="100%" stopColor="#FDE68A" />
            </linearGradient>
          </defs>
          <rect x="6" y="6" width="68" height="68" rx="22" fill="url(#fx-cute-read-bg)" />
          {/* Open book wings */}
          <path
            d="M17 28C17 25 20 23 24 23C31 23 37 26 40 30C43 26 49 23 56 23C60 23 63 25 63 28V54C63 56 61 58 58 58C50 58 44 59 40 62C36 59 30 58 22 58C19 58 17 56 17 54V28Z"
            fill="#FFFFFF"
            stroke="#92400E"
            strokeWidth="2.3"
            strokeLinejoin="round"
          />
          <path d="M40 30V61" stroke="#D97706" strokeWidth="2" strokeLinecap="round" />
          {/* Cute ribbon bookmark */}
          <path d="M48 24V40L51.5 37.5L55 40V23.5" fill="#F43F5E" />
          {/* Happy sleepy eyes on left & right pages */}
          <circle cx="29" cy="41" r="2.1" fill="#451A03" />
          <circle cx="51" cy="46" r="2.1" fill="#451A03" />
          <path d="M25.5 48.5C27.5 50.5 31 50.5 33 48.5" stroke="#451A03" strokeWidth="2" strokeLinecap="round" />
          <ellipse cx="24" cy="45" rx="2.4" ry="1.4" fill="#FDA4AF" />
          <ellipse cx="56" cy="50" rx="2.4" ry="1.4" fill="#FDA4AF" />
          {/* Mini sparkles */}
          <path d="M40 14L41.4 17.6L45 19L41.4 20.4L40 24L38.6 20.4L35 19L38.6 17.6L40 14Z" fill="#D97706" />
        </motion.svg>
      );

    case 'analytics':
      // Cute Smiling Rising-Bar Star Buddy
      return (
        <motion.svg
          viewBox="0 0 80 80"
          fill="none"
          className={className}
          whileHover={{ y: -4, scale: 1.07 }}
          transition={{ duration: 0.45 }}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="fx-cute-ana-bg" x1="8" y1="8" x2="72" y2="72" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#E0F2FE" />
              <stop offset="100%" stopColor="#C7D2FE" />
            </linearGradient>
          </defs>
          <rect x="6" y="6" width="68" height="68" rx="22" fill="url(#fx-cute-ana-bg)" />
          {/* Three cute pastel pill bars */}
          <rect x="19" y="42" width="11" height="20" rx="5.5" fill="#38BDF8" />
          <rect x="34.5" y="32" width="11" height="30" rx="5.5" fill="#818CF8" />
          <rect x="50" y="21" width="11" height="41" rx="5.5" fill="#006948" />
          {/* Happy eyes on middle bar */}
          <circle cx="38" cy="44" r="1.5" fill="#FFFFFF" />
          <circle cx="42" cy="44" r="1.5" fill="#FFFFFF" />
          <path d="M38.5 47.5C39.5 48.8 40.8 48.8 41.8 47.5" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" />
          {/* Little floating crown star above tallest bar */}
          <path d="M55.5 11L57 14.5L60.5 16L57 17.5L55.5 21L54 17.5L50.5 16L54 14.5L55.5 11Z" fill="#F59E0B" />
        </motion.svg>
      );

    case 'notes':
      // Cute Cloud-Paper Origami Buddy
      return (
        <motion.svg
          viewBox="0 0 80 80"
          fill="none"
          className={className}
          whileHover={{ rotate: [0, 5, -3, 0], scale: 1.07 }}
          transition={{ duration: 0.55 }}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="fx-cute-notes-bg" x1="8" y1="8" x2="72" y2="72" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#F3E8FF" />
              <stop offset="100%" stopColor="#E9D5FF" />
            </linearGradient>
          </defs>
          <rect x="6" y="6" width="68" height="68" rx="22" fill="url(#fx-cute-notes-bg)" />
          {/* Stacked cute note sheet */}
          <rect x="22" y="18" width="38" height="44" rx="11" transform="rotate(6 41 40)" fill="#DDD6FE" />
          <rect x="19" y="20" width="38" height="44" rx="11" fill="#FFFFFF" stroke="#7C3AED" strokeWidth="2.3" />
          {/* Folded corner */}
          <path d="M46 20V30H57" stroke="#7C3AED" strokeWidth="2" strokeLinejoin="round" />
          {/* Smiling face */}
          <circle cx="32" cy="39" r="2.2" fill="#4C1D95" />
          <circle cx="44" cy="39" r="2.2" fill="#4C1D95" />
          <circle cx="31.3" cy="38.2" r="0.8" fill="white" />
          <circle cx="43.3" cy="38.2" r="0.8" fill="white" />
          <ellipse cx="27.5" cy="42.5" rx="2.5" ry="1.4" fill="#F9A8D4" />
          <ellipse cx="48.5" cy="42.5" rx="2.5" ry="1.4" fill="#F9A8D4" />
          <path d="M35.5 43.5C37 45.5 39.5 45.5 41 43.5" stroke="#4C1D95" strokeWidth="2" strokeLinecap="round" />
          {/* Note lines */}
          <path d="M27 52H49" stroke="#C4B5FD" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M27 57H41" stroke="#DDD6FE" strokeWidth="2.4" strokeLinecap="round" />
        </motion.svg>
      );

    case 'handwriting':
      // Cute Fountain Pen Nib Buddy drawing an ink swirl
      return (
        <motion.svg
          viewBox="0 0 80 80"
          fill="none"
          className={className}
          whileHover={{ rotate: [-3, 5, -2, 0], scale: 1.07 }}
          transition={{ duration: 0.5 }}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="fx-cute-hw-bg" x1="8" y1="8" x2="72" y2="72" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FCE7F3" />
              <stop offset="100%" stopColor="#E0E7FF" />
            </linearGradient>
          </defs>
          <rect x="6" y="6" width="68" height="68" rx="22" fill="url(#fx-cute-hw-bg)" />
          {/* Playful handwritten ink flourish */}
          <path
            d="M17 58C24 52 29 63 37 56C43 51 49 58 59 54"
            stroke="#6366F1"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          {/* Cute angled pen body */}
          <g transform="rotate(-14 40 36)">
            <path
              d="M32 18H48L51 40L40 53L29 40L32 18Z"
              fill="#FFFFFF"
              stroke="#1E293B"
              strokeWidth="2.3"
              strokeLinejoin="round"
            />
            <path d="M32 18H48V26H32V18Z" fill="#EC4899" />
            <circle cx="36" cy="34" r="2" fill="#1E293B" />
            <circle cx="44" cy="34" r="2" fill="#1E293B" />
            <path d="M37.8 38.2C39 39.8 41 39.8 42.2 38.2" stroke="#1E293B" strokeWidth="1.8" strokeLinecap="round" />
            <circle cx="40" cy="45" r="2" fill="#6366F1" />
          </g>
        </motion.svg>
      );

    case 'games':
      // Cute Sparkling Mind / Puzzle Cube Mascot
      return (
        <motion.svg
          viewBox="0 0 80 80"
          fill="none"
          className={className}
          whileHover={{ rotate: [0, -5, 5, 0], scale: 1.08 }}
          transition={{ duration: 0.55 }}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="fx-cute-game-bg" x1="8" y1="8" x2="72" y2="72" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#CCFBF1" />
              <stop offset="100%" stopColor="#FCE7F3" />
            </linearGradient>
          </defs>
          <rect x="6" y="6" width="68" height="68" rx="22" fill="url(#fx-cute-game-bg)" />
          {/* Cute rounded puzzle block */}
          <rect x="21" y="23" width="38" height="38" rx="14" fill="#14B8A6" />
          <circle cx="40" cy="21" r="6" fill="#14B8A6" />
          <circle cx="60" cy="42" r="5.5" fill="#14B8A6" />
          {/* Inner glossy highlight */}
          <rect x="26" y="28" width="12" height="5" rx="2.5" fill="white" fillOpacity="0.35" />
          {/* Cute joyful face */}
          <circle cx="33.5" cy="41" r="2.4" fill="#042F2E" />
          <circle cx="46.5" cy="41" r="2.4" fill="#042F2E" />
          <circle cx="32.7" cy="40.2" r="0.9" fill="white" />
          <circle cx="45.7" cy="40.2" r="0.9" fill="white" />
          <ellipse cx="28.8" cy="45.5" rx="2.8" ry="1.6" fill="#FDE68A" fillOpacity="0.85" />
          <ellipse cx="51.2" cy="45.5" rx="2.8" ry="1.6" fill="#FDE68A" fillOpacity="0.85" />
          <path d="M36.5 46.5C38 49 42 49 43.5 46.5" stroke="#042F2E" strokeWidth="2.1" strokeLinecap="round" />
          {/* Orbiting sparkle */}
          <path d="M18 20L19.4 23.2L22.6 24.6L19.4 26L18 29.2L16.6 26L13.4 24.6L16.6 23.2L18 20Z" fill="#EC4899" />
        </motion.svg>
      );
  }
};
