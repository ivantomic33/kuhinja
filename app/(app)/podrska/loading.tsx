import "@/components/support/support-workspace.css";

/** Same frame as the Support workspace, so the layout does not jump when data arrives. */
export default function SupportLoading() {
  return (
    <div className="sw" data-view="inbox" data-details="off" aria-busy="true">
      <header className="sw-top">
        <h1>Podrška</h1>
        <span className="sw-sep" aria-hidden="true" />
        <p>Razgovori sa Foodrino timom</p>
      </header>
      <div />
      <div className="sw-body" aria-hidden="true">
        <section className="sw-inbox">
          <div className="sw-inbox-head"><span className="sw-sk" style={{ height: 12, width: 80 }} /></div>
          <div className="sw-tools"><span className="sw-sk" style={{ height: 32 }} /></div>
          <ul className="sw-list">
            {[82, 64, 74, 58, 70].map((width) => (
              <li key={width} className="sw-item">
                <span className="sw-sk" style={{ height: 12, width: `${width}%` }} />
                <span className="sw-sk" style={{ height: 10, width: "40%" }} />
              </li>
            ))}
          </ul>
        </section>
        <section className="sw-thread">
          <div className="sw-th-head">
            <div className="sw-th-title">
              <span className="sw-sk" style={{ height: 14, width: "45%" }} />
              <span className="sw-sk" style={{ height: 10, width: "22%", marginTop: 8 }} />
            </div>
          </div>
          <div className="sw-scroll">
            <div className="sw-inner">
              {[62, 40, 70, 34].map((width, index) => (
                <div key={width} className={index % 2 ? "sw-grp is-me" : "sw-grp is-support"}>
                  {index % 2 ? null : <span className="sw-sk" style={{ width: 28, height: 28 }} />}
                  <div className="sw-grp-body" style={{ width: `${width}%` }}>
                    <span className="sw-sk" style={{ height: index === 2 ? 64 : 36 }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
      <span className="sr-only" role="status">Učitavanje razgovora…</span>
    </div>
  );
}
