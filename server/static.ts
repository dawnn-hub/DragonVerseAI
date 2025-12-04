import express, { type Express } from "express";
import fs from "fs";
import path from "path";

export function serveStatic(app: Express) {
  const distPath = path.resolve(__dirname, "public");
  if (!fs.existsSync(distPath)) {
    throw new Error(
      `Could not find the build directory: ${distPath}, make sure to build the client first`,
    );
  }

  // Serve generated portraits from attached_assets/portraits
  const portraitsPath = path.resolve(process.cwd(), "attached_assets", "portraits");
  if (!fs.existsSync(portraitsPath)) {
    fs.mkdirSync(portraitsPath, { recursive: true });
  }
  app.use("/assets/portraits", express.static(portraitsPath));

  app.use(express.static(distPath));

  // fall through to index.html if the file doesn't exist
  app.use("*", (_req, res) => {
    res.sendFile(path.resolve(distPath, "index.html"));
  });
}
