define(function (require) {
    "use strict";
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');

    var template = require('text!./tpl/menu.html');
    return Gonrin.ModelView.extend({
        template: template,
        modelSchema: {},
        urlPrefix: "/api/v1/",
        collectionName: "leave_request",
        pathCollectionName: "leave_request",
        uiControl: {},
        render: function () {
            var self = this;
            self.$el.addClass("row");
            // this.model.fetch({
            //     success: function (data) {
            //         self.applyBindings();
            //         // self.registerEvents();
            //         self.registerButtonEvents();
            //         // self.renderMemberView();
            //     },
            //     error: function () {
            //         self.getApp().notify("Get Menu data Eror");
            //     },
            // });
            self.applyBindings();
            // self.registerEvents();
            self.registerButtonEvents();
        },
        registerEvents: function () {
            var self = this;
        //     self.$el.find("#project_name").html(self.model.get('name'));
        //     self.$el.find("#contractor_name").html(self.model.get('contractor_name'));
        //     self.$el.find("#project_category").html(self.model.get('project_category') !== null ? self.model.get('project_category').name : "");
        },
        registerButtonEvents: function () {
            var self = this;
            var project_id = self.model.get("id");
            self.$el.find('#back').click(function () {
                // Backbone.history.history.back();
                var path = "project/collection";
                self.getApp().router.navigate(path);
            });
            // self.$el.find("#delete").unbind("click").bind("click", function () {
            //     self.model.destroy({
            //         success: function (model, response) {
            //             self.getApp().notify('Xoá dữ liệu thành công');
            //             // self.getApp().getRouter().navigate("OrganizationProv/collection");
            //             self.getApp().getRouter().navigate(self.pathCollectionName + "/collection");
            //         },
            //         error: function (model, xhr, options) {
            //             self.getApp().notify('Xoá dữ liệu không thành công!');
            //         }
            //     });
            // });
            self.$el.find('#summary').unbind("click").bind("click", function () {
                self.getApp().showloading();
                self.getApp().getRouter().navigate("leave_tracker/summary");
                self.getApp().hideloading();
            });
            // self.$el.find('#balance').unbind("click").bind("click", function () {
            //     self.getApp().showloading();
            //     self.getApp().getRouter().navigate("leave_tracker/balance?id=" + project_id + "&project_id=" + project_id);
            //     self.getApp().hideloading();
            // });
            self.$el.find('#balance').unbind("click").bind("click", function () {
                self.getApp().showloading();
                self.getApp().getRouter().navigate("leave_balance/collection");
                self.getApp().hideloading();
            });
            self.$el.find('#request').unbind("click").bind("click", function () {
                self.getApp().showloading();
                self.getApp().getRouter().navigate("leave_request/collection");
                self.getApp().hideloading();
            });
        },
    });
});