import Link from "next/link";
import { ClipboardList } from "lucide-react";
import { CustomerScreen } from "@/components/customer/CustomerScreen";
import { ShopFooter } from "@/components/customer/ShopFooter";
import styles from "@/components/customer/customer.module.css";

export default function HomePage() {
  return (
    <main className={styles.shop}>
      <div className={styles.topbar}>
        <div>
          <p className={styles.eyebrow}>Delivery and pickup</p>
          <h1>Fredi the Pizza Grok</h1>
        </div>
        <Link className={styles.navLink} href="/ops">
          <ClipboardList aria-hidden="true" size={18} />
          Open ops
        </Link>
      </div>
      <CustomerScreen />
      <ShopFooter />
    </main>
  );
}
