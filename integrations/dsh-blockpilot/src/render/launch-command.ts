/**
 * 可复制的启动命令。参数数组是执行事实，shell 文本只在消费者这一层生成。
 * PowerShell 的分号、变量与调用运算符不能沿用 POSIX 的引用规则。
 */
export type LaunchShell = 'powershell' | 'posix'

function quote(value: string, shell: LaunchShell): string {
  if (
    (shell === 'powershell' ? /^[A-Za-z0-9_./:=,+%\\-]+$/ : /^[A-Za-z0-9_./:=,+%-]+$/).test(value)
  ) {
    return value
  }
  return shell === 'powershell'
    ? `'${value.replace(/'/g, "''")}'`
    : `'${value.replace(/'/g, `'"'"'`)}'`
}

export function formatLaunchCommand(
  java: string,
  args: readonly string[],
  cwd: string,
  shell: LaunchShell,
): string {
  const command = [quote(java, shell), ...args.map((arg) => quote(arg, shell))].join(' ')
  // Forge 等加载器的参数可能引用相对路径，必须先切换到计划的工作目录。
  return shell === 'powershell'
    ? `Set-Location -LiteralPath ${quote(cwd, shell)} -ErrorAction Stop\n& ${command}`
    : `cd ${quote(cwd, shell)} && ${command}`
}
