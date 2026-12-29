define(function (require) {
    "use strict";
    var $ = require("jquery"),
        _ = require("underscore"),
        Gonrin = require("gonrin");
    var template = require("text!./tpl/mapping_keys_dialog.html");
    var schema = require("json!schema/NotifySchema.json");
    // var TemplateHelper = require("app/common/TemplateHelper");

    var notify_keys = require('json!app/constant/notify_template.json');

    return Gonrin.DialogView.extend({
        template: template,
        modelSchema: schema,
        urlPrefix: "/api/v1/",
        onInit: true,
        collectionName: "notify",
        static_field: "#static_field_content",
        render: function () {
            const self = this;
            self.render_static_field();

            self.$el.find('table tbody button').unbind("click").bind("click", function (event) {
                event.stopPropagation();
                var this_ = this;
                let row_data = self.$el.find(this).closest("tr").data("row_data");
                let text_value = '';
                console.log("this++++++++++++++++++_", this, row_data);
                text_value = row_data?.field_mapping_key ?? '';
                navigator.clipboard.writeText(text_value);
                self.getApp().notify({ message: 'Copy ' + text_value + ' to clipboard' }, { type: "success" });
                self.close();
            });

            self.$el.find('#btn_close').unbind("click").bind("click", function () {
                self.close();
            });

            self.$el.find('#btn_save').unbind("click").bind("click", function () {
                self.close();
            });
        },
        render_static_field: function (params) {
            var self = this;
            self.$el.find(self.static_field).html(`<table class="table border mb-0">
                <thead class="table-light fw-semibold">
                    <tr class="align-middle">
                        <th class="text-center" colspan="1">#</th>
                        <th class="text-center" colspan="1">Field name</th>
                        <th class="text-center" colspan="1">Field key</th>
                        <th class="text-center" colspan="1">Field mapping key</th>
                        <th class="text-center" colspan="1"></th>
                    </tr>
                </thead>
                <tbody>
                    
                </tbody>
            </table>`);
            // let html_investor = `<tr><td colspan="4">Notify Keys</td></tr>`;
            // self.$el.find(self.static_field).find('table tbody').append(html_investor);
            notify_keys.forEach(function (notify_obj, index) {
                let html_ = `<tr class="align-middle">
                    <td class="text-center" colspan="1">${index + 1}</td>
                    <td class="" colspan="1">
                        <div class="clearfix">
                            ${notify_obj.field_name ?? ''}
                        </div>
                    </td>
                    <td colspan="1">
                        <div class="clearfix">
                        ${notify_obj.field_key ?? ''}
                        </div>
                    </td>
                    <td colspan="1 bootstrap-css">
                        <div class="d-flex justify-content-between">
                            <div class="mapping_key">
                                ${notify_obj?.field_mapping_key ?? ''}   
                            </div>
                        </div>
                    </td>                    
                    <td colspan="1">
                        <div class="clearfix">
                            <button class="btn btn-sm btn-white text-danger mr-0 py-0 copy_key" 
                                title="Copy mapping key" type="button" 
                                data-keyid="${notify_obj?.id ?? ''}">
                                <i class="fas fa-copy"></i>
                            </button>
                        </div>
                    </td>
                </tr>`;
                let trow_ = $(html_).data("row_data", notify_obj);
                self.$el.find(self.static_field).find('table tbody').append(trow_);
            });

        },
    });
});
