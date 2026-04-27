"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EmailType = void 0;
// enums/email-type.enum.ts
var EmailType;
(function (EmailType) {
    EmailType["ACTOR_UPGRADE"] = "actor-upgrade";
    EmailType["CONGRATULATIONS"] = "congratulations";
    EmailType["INVITATION"] = "invitation";
    EmailType["PASSWORD_RESET"] = "password-reset";
    EmailType["TEAM_WELCOME"] = "team-welcome";
    EmailType["TRANSACTION_COMPLETED"] = "transaction-completed";
    EmailType["VERIFICATION"] = "verification";
    EmailType["WELCOME"] = "welcome";
})(EmailType || (exports.EmailType = EmailType = {}));
