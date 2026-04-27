"use strict";
// WIKI Module Enums
// Note: Rarity enum is imported from rarity.enum.ts (shared across all modules)
Object.defineProperty(exports, "__esModule", { value: true });
exports.NumberingType = exports.ContainerType = exports.MetadataType = exports.SuggestionStatus = void 0;
var SuggestionStatus;
(function (SuggestionStatus) {
    SuggestionStatus["PENDING"] = "PENDING";
    SuggestionStatus["SIMILARITY_CHECK"] = "SIMILARITY_CHECK";
    SuggestionStatus["PUBLISHER_REVIEW"] = "PUBLISHER_REVIEW";
    SuggestionStatus["COMMUNITY_VOTING"] = "COMMUNITY_VOTING";
    SuggestionStatus["SYSTEM_REVIEW"] = "SYSTEM_REVIEW";
    SuggestionStatus["APPROVED"] = "APPROVED";
    SuggestionStatus["REJECTED"] = "REJECTED";
    SuggestionStatus["MERGED"] = "MERGED";
})(SuggestionStatus || (exports.SuggestionStatus = SuggestionStatus = {}));
var MetadataType;
(function (MetadataType) {
    MetadataType["TRADING_CARDS"] = "TRADING_CARDS";
    MetadataType["COINS"] = "COINS";
    MetadataType["STAMPS"] = "STAMPS";
    MetadataType["BOOKS"] = "BOOKS";
    MetadataType["COMICS"] = "COMICS";
    MetadataType["FIGURES"] = "FIGURES";
    MetadataType["TOYS"] = "TOYS";
    MetadataType["VINYL_RECORDS"] = "VINYL_RECORDS";
    MetadataType["VIDEO_GAMES"] = "VIDEO_GAMES";
    MetadataType["MEMORABILIA"] = "MEMORABILIA";
    MetadataType["ART"] = "ART";
    MetadataType["ANTIQUES"] = "ANTIQUES";
    MetadataType["OTHER"] = "OTHER";
})(MetadataType || (exports.MetadataType = MetadataType = {}));
var ContainerType;
(function (ContainerType) {
    ContainerType["ALBUM"] = "ALBUM";
    ContainerType["BINDER"] = "BINDER";
    ContainerType["BOX"] = "BOX";
    ContainerType["CASE"] = "CASE";
    ContainerType["FOLDER"] = "FOLDER";
    ContainerType["FRAME"] = "FRAME";
    ContainerType["NONE"] = "NONE";
})(ContainerType || (exports.ContainerType = ContainerType = {}));
var NumberingType;
(function (NumberingType) {
    NumberingType["NUMBERED"] = "NUMBERED";
    NumberingType["ALPHANUMERIC"] = "ALPHANUMERIC";
    NumberingType["NONE"] = "NONE";
    NumberingType["CUSTOM"] = "CUSTOM";
})(NumberingType || (exports.NumberingType = NumberingType = {}));
