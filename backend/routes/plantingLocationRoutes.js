const express = require("express");
const {
  getAllPlantingLocations,
  getPlantingLocation,
  createPlantingLocation,
  updatePlantingLocation,
  deletePlantingLocation,
} = require("../controllers/plantingLocationController");
const { protect, restrictTo, requirePermission, staffElevate } = require("../middleware/auth");

const router = express.Router();

// Public routes
router.get("/", getAllPlantingLocations);
router.get("/:id", getPlantingLocation);

// Protected routes (admin only)
router.use(protect);
router.use(requirePermission("planting_locations"));

router.post("/", createPlantingLocation);
router.patch("/:id", updatePlantingLocation);
router.delete("/:id", deletePlantingLocation);

module.exports = router;
