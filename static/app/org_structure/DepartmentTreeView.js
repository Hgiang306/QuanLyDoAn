define(function (require) {
    "use strict";
    var $ = require("jquery"),
        _ = require("underscore"),
        Gonrin = require("gonrin");

    var tpl = require("text!./tpl/department_tree.html");
    var TemplateHelper = require("app/common/TemplateHelper");
    var Helper = require("app/common/Helper");
    var CONSTANT = require("app/common/Constants");

    return Gonrin.View.extend({
        template: tpl,
        render: function () {
            // this.applyBindings();
            var self = this;
            self.$el.find('#chart-container').empty();
            // self.fetchData();
            $.ajax({
                url: self.getApp().serviceURL + "/api/v1/department_tree",
                dataType: "json",
                success: function (data) {
                    self.renderTree(data);
                },
                error: function (XMLHttpRequest, textStatus, errorThrown) {
                    // loader.hide();

                },
            });



            //   var oc = $('#chart-container').orgchart({
            //     'data' : datascource,
            //     'nodeContent': 'title',
            //     'nodeId': 'id'
            //   });
        },
        fetchData: function (employee_id) {
            var self = this;
            // var datascource = {
            //     'id': 'n1',
            //     'name': 'Su Miao',
            //     'title': 'department manager',
            //     'relationship': '111',
            //     'children': [
            //         { 'id': 'n2', 'name': 'Tie Hua', 'title': 'senior engineer', 'relationship': '111' },
            //         { 'id': 'n3', 'name': 'Hei Hei', 'title': 'senior engineer', 'relationship': '111' }
            //     ]
            // };
            

        },
        renderTree: function (datascource) {
            const self = this;
            
            var oc = self.$el.find('#chart-container').orgchart({
                'data': datascource,
                'nodeContent': 'title',
                'nodeId': 'id'
            });

            console.log("init datasource", datascource);

            oc.$chart.on('click', '.topEdge, .horizontalEdge', function(e) {
                var $chart = oc.$chart;
                var $topEdge = $(e.target);
                var $node = $topEdge.parent();
                var parentState = oc.getNodeState($node, 'parent');
                console.log("chart click", parentState,parentState.exist);
                if (!parentState.exist) {
                  if (!($chart.data('inAjax') === true)) {
                    $topEdge.addClass('hidden');
                    $node.append(`<i class="oci oci-spinner spinner"></i>`)
                    $node.children().not('.spinner').css('opacity', 0.2);
                    $chart.data('inAjax', true);

                    $.ajax({
                      'url': self.getApp().serviceURL + "/api/v1/department_tree?department_id=" + $node.data('nodeData').id,
                      'dataType': 'json'
                    })
                    .done(function(data, textStatus, jqXHR) {
                      oc.addAncestors(data, 'n0');
                    })
                    .always(function() {
                      $topEdge.removeClass('hidden');
                      $node.children('.spinner').remove();
                      $node.children().removeAttr('style');
                      $chart.data('inAjax', false);
                    });
                  }
                }
              });
          
              oc.$chart.on('click', '.bottomEdge', function(e) {
                var $chart = oc.$chart;
                var $bottomEdge = $(e.target);
                var $node = $bottomEdge.parent();
                var childrenState = oc.getNodeState($node, 'children');
                if (!childrenState.exist) {
                  if (!($chart.data('inAjax') === true)) {
                    $bottomEdge.addClass('hidden');
                    $node.append(`<i class="oci oci-spinner spinner"></i>`)
                    $node.children().not('.spinner').css('opacity', 0.2);
                    $chart.data('inAjax', true);
          
                    $.ajax({
                      'url': self.getApp().serviceURL + "/api/v1/department_tree?department_id=" + $node.data('nodeData').id,
                      'dataType': 'json'
                    })
                    .done(function(data, textStatus, jqXHR) {
                      oc.addDescendants(data, $node);
                    })
                    .always(function() {
                      $bottomEdge.removeClass('hidden');
                      $node.children('.spinner').remove();
                      $node.children().removeAttr('style');
                      $chart.data('inAjax', false);
                    });
                  }
                }
              });
        },



    });
});
