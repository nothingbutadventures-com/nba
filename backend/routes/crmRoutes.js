const express = require("express");
const c = require("../controllers/crmController");
const x = require("../controllers/crmExtrasController");
const { protect, requirePermission } = require("../middleware/auth");

const router = express.Router();
router.use(protect);

// Admin-panel permissions, one per CRM area (see config/adminPermissions.js). GET → view, writes → manage.
const CRM_ALL = ["crm_leads", "crm_campaigns", "crm_workflows", "crm_reports", "crm_settings"];
const anyCrm = requirePermission(CRM_ALL);
const leadsP = requirePermission("crm_leads");
const campaignsP = requirePermission("crm_campaigns");
const workflowsP = requirePermission("crm_workflows");
const reportsP = requirePermission("crm_reports");
const settingsP = requirePermission("crm_settings");

router.get("/meta", anyCrm, c.getMeta);
router.get("/dashboard", anyCrm, c.getDashboard);

router.get("/leads/board", leadsP, c.getBoard);
router.get("/leads/call-queue", leadsP, c.getCallQueue);
router.get("/leads/export", requirePermission("crm_leads", { action: "manage" }), c.exportLeads); // exporting contact data needs manage
router.post("/leads/import", leadsP, c.importLeads);
router.post("/leads/bulk", leadsP, c.bulkLeads);
router.post("/sync", leadsP, c.syncCustomers);
router.route("/leads").all(leadsP).get(c.getLeads).post(c.createLead);
router.route("/leads/:id").all(leadsP).get(c.getLead).patch(c.updateLead).delete(c.deleteLead);
router.patch("/leads/:id/stage", leadsP, c.changeLeadStage);
router.post("/leads/:id/activities", leadsP, c.addActivity);
router.post("/leads/:id/email", leadsP, c.sendLeadEmail);
router.post("/leads/:id/call", leadsP, c.logCall);
router.post("/leads/:id/enroll", leadsP, c.enrollLead);

router.get("/settings", anyCrm, x.getSettings); // custom-field definitions are needed by every CRM screen
router.patch("/settings", settingsP, x.updateSettings);
router.get("/reports", reportsP, x.getReports);
router.get("/duplicates", leadsP, x.findDuplicates);
router.post("/leads/merge", leadsP, x.mergeLeads);
router.route("/forms").all(workflowsP).get(x.getForms).post(x.createForm);
router.route("/forms/:id").all(workflowsP).get(x.getForm).patch(x.updateForm).delete(x.deleteForm);

router.route("/tasks").all(leadsP).get(c.getTasks).post(c.createTask);
router.route("/tasks/:id").all(leadsP).patch(c.updateTask).delete(c.deleteTask);

router.post("/segments/preview", requirePermission(["crm_leads", "crm_campaigns", "crm_workflows"], { action: "view" }), c.previewSegment);
router.get("/segments", anyCrm, c.getSegments);
router.post("/segments", requirePermission(["crm_leads", "crm_campaigns"]), c.createSegment);
router.route("/segments/:id").all(requirePermission(["crm_leads", "crm_campaigns"])).patch(c.updateSegment).delete(c.deleteSegment);

router.get("/templates", anyCrm, c.getTemplates); // workflow editor + lead composer pick from templates
router.post("/templates", campaignsP, c.createTemplate);
router.route("/templates/:id").all(campaignsP).patch(c.updateTemplate).delete(c.deleteTemplate);

router.post("/campaigns/audience-count", requirePermission(["crm_campaigns", "crm_workflows"], { action: "view" }), c.audienceCount);
router.route("/campaigns").all(campaignsP).get(c.getCampaigns).post(c.createCampaign);
router.route("/campaigns/:id").all(campaignsP).get(c.getCampaign).patch(c.updateCampaign).delete(c.deleteCampaign);
router.post("/campaigns/:id/duplicate", campaignsP, c.duplicateCampaign);
router.post("/campaigns/:id/send", campaignsP, c.sendCampaignNow);
router.post("/campaigns/:id/schedule", campaignsP, c.scheduleCampaign);
router.post("/campaigns/:id/unschedule", campaignsP, c.unscheduleCampaign);
router.post("/campaigns/:id/test", campaignsP, c.testCampaign);
router.get("/campaigns/:id/recipients", campaignsP, c.getCampaignRecipients);

router.post("/automations/from-recipe", workflowsP, c.createFromRecipe);
router.route("/automations").all(workflowsP).get(c.getAutomations).post(c.createAutomation);
router.route("/automations/:id").all(workflowsP).get(c.getAutomation).patch(c.updateAutomation).delete(c.deleteAutomation);
router.patch("/automations/:id/toggle", workflowsP, c.toggleAutomation);
router.post("/automations/:id/duplicate", workflowsP, c.duplicateAutomation);
router.post("/automations/:id/test", workflowsP, c.testAutomation);
router.get("/automations/:id/runs", workflowsP, c.getAutomationRuns);

module.exports = router;
