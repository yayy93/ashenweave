import Phaser from "phaser";
import "./style.css";
import { WorldScene } from "./scenes/WorldScene";

new Phaser.Game({
  type: Phaser.AUTO,
  parent: "game",
  width: 1024,
  height: 640,
  backgroundColor: "#182b31",
  scene: [WorldScene],
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
});
