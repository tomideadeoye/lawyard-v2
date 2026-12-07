import type { Metadata } from "next";
import Link from "next/link";
import styles from "./about.module.css";

export const metadata: Metadata = {
  title: "About Lawyard",
  description:
    "Lawyard is a legal media and services platform: legal news and analysis, plus a directory of reviewed lawyers and law firms.",
};

/**
 * Only claims the product can stand behind. The previous page introduced a
 * fictional "Chief Legal Engineer" and promised AI in the legal workflow; a
 * directory that is paid for by lawyers cannot open with invented staff.
 */
export default function AboutPage() {
  return (
    <main className={styles.main}>
      <section className={styles.hero}>
        <div className={styles.badge}>ABOUT LAWYARD</div>
        <h1>
          Legal news worth reading, and <span className="gradient-text">lawyers worth finding</span>.
        </h1>
        <p className={styles.subtitle}>
          Lawyard is a legal media and services platform. We publish legal news, analysis and
          interviews, and we run a directory where clients can find lawyers and law firms.
        </p>
      </section>

      <div className={styles.contentGrid}>
        <div className={styles.contentBlock}>
          <h2>Discovery, not intermediation</h2>
          <p>
            The directory exists to help a client find the right lawyer, not to stand between
            them. We do not take instructions, hold client money or take a share of a legal fee.
            A client contacts a lawyer directly, or does not — that is their decision to make.
          </p>
        </div>

        <div className={styles.contentBlock}>
          <h2>Reviewed before it appears</h2>
          <p>
            A listing is reviewed by a person before it goes live. Review covers the practising
            details a lawyer supplies; it is not a warranty of outcome, and it is not a substitute
            for a client doing their own checks.
          </p>
        </div>

        <div className={styles.contentBlock}>
          <h2>How the directory is paid for</h2>
          <p>
            Lawyers and firms pay an annual fee for a listing, which is what keeps the directory
            free to browse and free of paid rankings. Advertising on our media pages is sold
            separately and is always labelled as advertising.
          </p>
        </div>

        <div className={styles.contentBlock}>
          <h2>Where we work</h2>
          <p>
            Lawyard is not limited to one country. We publish for readers in Nigeria, the United
            Kingdom, the United States, Canada, Ghana and South Africa, and the directory is open
            to practitioners wherever they are qualified.
          </p>
        </div>
      </div>

      <section className={styles.team}>
        <h2>Corrections and questions</h2>
        <p>
          If something on this site is wrong — a listing, an article, a price — tell us and we will
          fix it. <Link href="/contact">Contact Lawyard</Link>.
        </p>
      </section>
    </main>
  );
}
