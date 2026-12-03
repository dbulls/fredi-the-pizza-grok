import { STORE_ADDRESS } from "@/lib/geo";
import { storeHoursSummary } from "@/lib/hours";
import styles from "./customer.module.css";

const CONTACT_EMAIL = "hello@fredipizza.com";
const REVIEW_URL =
  "https://www.google.com/maps/search/?api=1&query=" +
  encodeURIComponent(`Fredi the Pizza Grok ${STORE_ADDRESS}`);

export function ShopFooter() {
  return (
    <footer className={styles.footer}>
      <div className={styles.footerBrand}>
        <p className={styles.footerName}>Fredi the Pizza Grok</p>
        <p className={styles.footerHours}>Hours: {storeHoursSummary()}</p>
        <p className={styles.footerAddress}>{STORE_ADDRESS}</p>
      </div>
      <nav className={styles.footerLinks} aria-label="Store links">
        <a className={styles.footerLink} href={`mailto:${CONTACT_EMAIL}`}>
          Contact us
        </a>
        <a
          className={styles.footerLink}
          href={REVIEW_URL}
          target="_blank"
          rel="noopener noreferrer"
        >
          Leave a review
        </a>
      </nav>
    </footer>
  );
}
