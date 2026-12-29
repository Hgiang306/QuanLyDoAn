define(function (require) {
    "use strict";
    var $ = require('jquery'),
        _ = require('underscore'),
        Gonrin = require('gonrin');

    var template = require('text!./tpl/members_view.html'),
        schema = require("json!schema/ProjectEmployeeSchema.json");
    var project_roles = require('json!app/constant/project_role.json');
    // var currencyFormat = {
    //     symbol : "",		// default currency symbol is '$'
    //     format : "%v %s",	// controls output: %s = symbol, %v = value (can be object, see docs)
    //     decimal : ",",		// decimal point separator
    //     thousand : ".",		// thousands separator
    //     precision : 0,		// decimal places
    //     grouping : 3		// digit grouping (not implemented yet)
    // };

    return Gonrin.ItemView.extend({
        template: template,
        bindings: "chitiet-bind",

        modelSchema: schema,
        tagName: "tr",
        urlPrefix: "/api/v1/",
        collectionName: "projects_employees",
        foreignRemoteField: "id",
        foreignField: "project_id",
        uiControl: {
            fields: []
        },

        render: function () {
            var self = this;
            let gitlab_role_index
            console.log(' self.model', self.model.toJSON());
            // if (!self.model.get("id")) {
            //     self.model.set("id", gonrin.uuid());
            // }
            // if ((!!self.viewData) && (self.viewData.readonly == true)) {
            //     self.$el.find("#tondauky").attr("readonly", true);
            //     self.$el.find("#nhaptrongky").attr("readonly", true);
            //     self.$el.find("#xuattrongky").attr("readonly", true);
            // }
            
            self.$el.find("#user_name").html(self.model.get("employee")?.user_name);
            self.$el.find("#email").html(self.model.get("employee")?.email);
            if (self.model.toJSON().gitlab_role_code == 10) {
                gitlab_role_index = 'Guest'
            } else if (self.model.toJSON().gitlab_role_code == 20) {
                gitlab_role_index = 'Reporter'
            } else if (self.model.toJSON().gitlab_role_code == 30) {
                gitlab_role_index = 'Developer'
            } else if (self.model.toJSON().gitlab_role_code == 40) {
                gitlab_role_index = 'Maintainer'
            }else if (self.model.toJSON().gitlab_role_code == 50) {
                gitlab_role_index = 'Owner'
            };
            self.$el.find('#gitlab_role_code').combobox({
                textField: "text",
                valueField: "value",
                placeholder: gitlab_role_index, 
                dataSource: project_roles,
            });
           
            this.applyBindings();
            // self.model.on("change", function () {
            //     self.tinhTonCuoiKy();
            // });
            self.$el.find("#itemRemove").unbind("click").bind("click", function () {
                let obj ={'employee_id': self.model.get("employee_id")};
                self.trigger("removeItem", obj);
				self.remove(true);
			});
            self.$el.attr('data-id',self.model.get('employee_id'));
            return this;    
        },


    });


});