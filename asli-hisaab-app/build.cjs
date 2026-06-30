const esbuild = require("esbuild");

esbuild.build({
  entryPoints: ["src/main.jsx"],
  bundle: true,
  outfile: "public/bundle.js",
  minify: true,
  loader: { ".js": "jsx" },
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' },
}).then(() => {
  console.log("Build done -> public/bundle.js");
}).catch((e) => {
  console.error(e);
  process.exit(1);
});
