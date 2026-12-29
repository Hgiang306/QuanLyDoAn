define(function (require) {
    "use strict";
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');

    var template = require('text!./tpl/test.html'),
        schema = require('json!schema/TaskSchema.json');

    return Gonrin.View.extend({
        template: template,
        modelSchema: schema,
        urlPrefix: "/api/v1/",
        collectionName: "task",
        collectionName2: "sprint",
        collectionName3: "epic",
        pathCollectionName: "project/back_log",
        back_bone_route: "back_log/collection",
        datatableClass: "table table-hover",
        project_id: null,
        backlog_container: "#backlog_container",
        epic_container: "epic_container",
        filterObj: {},
        tools: [],
        uiControl: {
            orderBy: [],
            extra_params: {},
            fields: [],
            selectedTrClass: "bg-none",
            datatableClass: "table table-mobile",
        },
        initialize: function () {
            // this.getApp().showloading();
        },
        render: function () {
            var self = this;
    
            return this;
        },       
    });
});