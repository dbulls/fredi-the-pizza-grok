import Link from "next/link";
import { CustomerScreen } from "@/components/customer/CustomerScreen";
import styles from "@/components/customer/customer.module.css";

export default function HomePage() {
  return (
    <main className={styles.shop}>
      <div className={styles.topbar}>
        <h1>Fredi the Pizza Grok</h1>
        <Link href="/ops">Open ops</Link>
      </div>
      <CustomerScreen />
    </main>
  );
}
