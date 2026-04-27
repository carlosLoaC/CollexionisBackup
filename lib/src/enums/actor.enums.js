"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OrganizationType = exports.ActorMembershipStatus = exports.ActorMembershipRole = void 0;
var ActorMembershipRole;
(function (ActorMembershipRole) {
    ActorMembershipRole["OWNER"] = "OWNER";
    ActorMembershipRole["ADMIN"] = "ADMIN";
    ActorMembershipRole["EDITOR"] = "EDITOR";
    ActorMembershipRole["OPERATOR"] = "OPERATOR";
    ActorMembershipRole["VIEWER"] = "VIEWER";
})(ActorMembershipRole || (exports.ActorMembershipRole = ActorMembershipRole = {}));
var ActorMembershipStatus;
(function (ActorMembershipStatus) {
    ActorMembershipStatus["INVITED"] = "INVITED";
    ActorMembershipStatus["ACTIVE"] = "ACTIVE";
    ActorMembershipStatus["SUSPENDED"] = "SUSPENDED";
    ActorMembershipStatus["REMOVED"] = "REMOVED";
})(ActorMembershipStatus || (exports.ActorMembershipStatus = ActorMembershipStatus = {}));
var OrganizationType;
(function (OrganizationType) {
    OrganizationType["COMPANY"] = "COMPANY";
    OrganizationType["NONPROFIT"] = "NONPROFIT";
    OrganizationType["GOVERNMENT"] = "GOVERNMENT";
    OrganizationType["OTHER"] = "OTHER";
})(OrganizationType || (exports.OrganizationType = OrganizationType = {}));
