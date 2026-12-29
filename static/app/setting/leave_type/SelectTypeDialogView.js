define(function (require) {
    "use strict";
    var $ = require("jquery"),
        _ = require("underscore"),
        Gonrin = require("gonrin");

    var tpl = require("text!./tpl/select_type_dialog.html");
    var translate_tpl = gonrin.template(tpl)({
        'static_url': static_url,
    });
    var template = _.template(translate_tpl);

    var schema = require("json!schema/LeaveTypeSchema.json");
    var TemplateHelper = require("app/common/TemplateHelper");
    var Helper = require("app/common/Helper");

    return Gonrin.DialogView.extend({
        // template: template,
        modelSchema: schema,
        urlPrefix: "/api/v1/",
        onInit: true,
        collectionName: "leave_type",
        tools: [],
        initialize: function () {
            // this.$el.html(template());
            // this.getApp().showloading();
        },
        validateData: function () {
            var self = this;
            let return_value = true;
            var keys = {
                "name": "Task name",
                "project_id": "Project ID"
            }
            let notify_value = '';
            self.$el.find('.is-valid').removeClass('is-valid');
            self.$el.find('.is-invalid').removeClass('is-invalid');
            for (var i = 0; i < Object.keys(keys).length; i++) {
                var key = Object.keys(keys)[i];
                if (!self.model.get(key)) {
                    notify_value = notify_value + keys[key] + ', ';
                    self.$el.find('#' + key).addClass('is-invalid');
                    if (key === 'start_time') {
                        self.$el.find('#' + key).parent().find('input').addClass('is-invalid');
                    }
                    return_value = false;
                } else {
                    self.$el.find('#' + key).addClass('is-valid');
                    // if ((key !== "quocgia_id") && (key !== "gioi_tinh")) {
                    //     self.model.set(key, self.model.get(key).trim());
                    // }
                }
            };
            if (!return_value) {
                self.getApp().notify({ message: "Please fill in " + notify_value }, { type: 'warning' });
            }
            return return_value;
        },
        render: function () {
            var self = this;
            this.$el.html(template());
            self.registerEvents();
            // self.applyBindings();
            // self.loadOnInit();
            // self.switchUI();
        },
        registerEvents: function () {
            var self = this;
            // .active
            self.$el.find(`input[name="leave_type"]`).unbind("click").bind("click", function () {
                self.$el.find(`.leave_type_card`).removeClass("active");
                self.$el.find(this).closest(`.leave_type_card`).addClass("active");
            });
            self.$el.find("#btn_apply").unbind("click").bind("click", function () {
                let type_value = null;
                type_value = self.$el.find('input[name="leave_type"]:checked').attr('id');
                console.log("type_value=============================================================", type_value);

                self.trigger("apply_type", type_value);
                self.close();
            });
            self.$el.find('#btn_close').unbind("click").bind("click", function () {
                self.close();
            });

            self.getApp().multi_language(self.$el);

        },
    });
});
