// 仅屏蔽 Next 构建期写 <distDir>/trace 的诊断流。
// 本机安全组件会拦截该文件 open()，导致 EPERM 中断构建；trace 只用于性能分析，跳过不影响产物。
const fs = require("fs");
const { Writable } = require("stream");

const original = fs.createWriteStream;

fs.createWriteStream = function patched(path, options) {
  const p = typeof path === "string" ? path : "";
  if (p.endsWith("trace") || p.endsWith("trace\\") || p.endsWith("trace/")) {
    return new Writable({
      write(_chunk, _enc, cb) {
        cb();
      },
    });
  }
  return original.apply(fs, arguments);
};
