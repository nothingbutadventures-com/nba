const express = require("express");
const c = require("../controllers/roleController");
const { protect, superAdminOnly } = require("../middleware/auth");

const router = express.Router();
router.use(protect);

// Any signed-in user: which admin sections can I open?
router.get("/my-access", c.myAccess);

// Everything below: unrestricted admins only (prevents privilege escalation through delegated roles)
router.use(superAdminOnly);
router.get("/catalog", c.catalog);
router.get("/assignable-users", c.assignableUsers);
router.post("/assign", c.assignRole);
router.route("/").get(c.listRoles).post(c.createRole);
router.route("/:id").patch(c.updateRole).delete(c.deleteRole);
router.post("/:id/duplicate", c.duplicateRole);
router.get("/:id/members", c.roleMembers);

module.exports = router;
