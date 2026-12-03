import Link from "next/link";
import { CustomerScreen } from "@/components/customer/CustomerScreen";
import { ShopFooter } from "@/components/customer/ShopFooter";
import styles from "@/components/customer/customer.module.css";

function HeroPizza() {
  return (
    <svg
      className={styles.heroPizza}
      viewBox="0 0 480 480"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <radialGradient id="heroBoard" cx="50%" cy="42%" r="58%">
          <stop offset="0%" stopColor="#f4ebe0" />
          <stop offset="100%" stopColor="#d9cbb8" />
        </radialGradient>
        <radialGradient id="heroShine" cx="32%" cy="28%" r="55%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="240" cy="248" r="196" fill="url(#heroBoard)" />
      <ellipse cx="240" cy="390" rx="150" ry="22" fill="#1c1916" opacity="0.14" />
      <circle cx="240" cy="230" r="168" fill="#c98a48" />
      <circle cx="240" cy="230" r="142" fill="#c83c1f" />
      <circle cx="240" cy="230" r="128" fill="#f0d57a" opacity="0.95" />
      <path
        d="M150 185c34-20 70-16 98 6M258 168c30 8 56 28 70 54M168 288c28 24 66 34 100 22"
        fill="none"
        stroke="#fff6c8"
        strokeWidth="9"
        strokeLinecap="round"
        opacity="0.5"
      />
      <g fill="#c41e12">
        <circle cx="176" cy="186" r="18" />
        <circle cx="248" cy="168" r="17" />
        <circle cx="312" cy="206" r="19" />
        <circle cx="170" cy="258" r="16" />
        <circle cx="236" cy="248" r="18" />
        <circle cx="300" cy="278" r="17" />
        <circle cx="214" cy="308" r="16" />
        <circle cx="278" cy="198" r="15" />
      </g>
      <g fill="#a31810" opacity="0.35">
        <circle cx="176" cy="186" r="6" />
        <circle cx="248" cy="168" r="5" />
        <circle cx="312" cy="206" r="6" />
        <circle cx="236" cy="248" r="6" />
      </g>
      <ellipse cx="188" cy="176" rx="42" ry="16" fill="#ffffff" opacity="0.22" />
      <circle cx="240" cy="230" r="168" fill="url(#heroShine)" />
    </svg>
  );
}

export default function HomePage() {
  return (
    <main className={styles.shop}>
      <header className={styles.hero}>
        <Link className={styles.opsLink} href="/ops">
          Open ops
        </Link>

        <div className={styles.heroStage}>
          <div className={styles.heroCopy}>
            <h1 className={styles.brand}>Fredi the Pizza Grok</h1>
            <p className={styles.headline}>Pies that hit the door hot.</p>
            <p className={styles.lede}>
              Neighborhood pizza for delivery or pickup — build yours and we fire the oven.
            </p>
            <div className={styles.ctaGroup}>
              <a className={styles.ctaPrimary} href="#menu">
                Order delivery
              </a>
              <a className={styles.ctaSecondary} href="#menu">
                Pickup
              </a>
            </div>
          </div>

          <div className={styles.heroVisual} aria-hidden="true">
            <HeroPizza />
          </div>
        </div>
      </header>

      <div id="menu" className={styles.shopBody}>
        <CustomerScreen />
        <ShopFooter />
      </div>
    </main>
  );
}
