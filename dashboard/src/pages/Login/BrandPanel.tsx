import styles from "./BrandPanel.module.less";
import curves from "../../assets/xiaozhu/9-img.svg";
import mark from "../../assets/xiaozhu/9-imgFrame.svg";

export default function BrandPanel() {
  return (
    <aside className={styles.panel}>
      <img alt="" className={styles.curves} src={curves} />
      <div className={styles.logo}>
        <img src={mark} alt="" />
        小筑
      </div>
      <section>
        <small>DESKTOP LEGAL AGENT</small>
        <h1>
          让法律工作，更专注
          <br />
          一点。
        </h1>
        <p>
          合同审查、案例检索、资料管理与办案
          Skill，集中在一个安静、可靠的工作空间。
        </p>
      </section>
      <footer>小筑 · 律师智能工作台</footer>
    </aside>
  );
}
