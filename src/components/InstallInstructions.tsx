export function InstallInstructions() {
  return (
    <details className="install-instructions">
      <summary>
        <span>
          <span className="eyebrow">离线使用</span>
          <strong>安装到设备</strong>
        </span>
        <span aria-hidden="true">查看说明</span>
      </summary>

      <div className="install-instructions-content">
        <section aria-labelledby="ios-install-title">
          <h3 id="ios-install-title">iPhone 或 iPad（Safari）</h3>
          <ol>
            <li>使用 Safari 打开“知识卡”。</li>
            <li>点击分享按钮。</li>
            <li>选择“添加到主屏幕”。</li>
            <li>点击主屏幕上的“知识卡”图标启动。</li>
          </ol>
        </section>

        <section aria-labelledby="desktop-install-title">
          <h3 id="desktop-install-title">电脑 Chrome 或 Edge</h3>
          <ol>
            <li>打开应用。</li>
            <li>点击地址栏中的安装图标，或通过浏览器菜单安装。</li>
            <li>安装后可像普通应用一样启动。</li>
          </ol>
        </section>
      </div>
    </details>
  )
}
