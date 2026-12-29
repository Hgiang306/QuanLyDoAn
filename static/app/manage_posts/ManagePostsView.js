define(function (require) {
  "use strict";
  var $ = require("jquery"),
    _ = require("underscore"),
    Gonrin = require("gonrin");

  var manage_posts_tpl = require("text!./tpl/manage_posts.html");
  var TemplateHelper = require("app/common/TemplateHelper");
  var Helper = require("app/common/Helper");
  var CONSTANT = require("app/common/Constants");
  let view_data = [    
    {
      "title": "Post",
      "link": "post/collection",
      "description": `A Post is a piece of content shared on a website or platform, such as articles, updates, or announcements, used to inform, engage, or connect with an audience.`
    },
    {
      "title": "PostCategory",
      "link": "post_category/collection",
      "description": `A Post Category organizes content into specific topics or themes, making it easier for users to navigate, find relevant information, and enhance overall content structure on websites or blogs.`
    },
    {
      "title": "Banner",
      "link": "banner/collection",
      "description": `A banner is a versatile marketing tool used to display messages, advertisements, or branding. It’s designed to grab attention, promote services, and enhance visibility both online and offline.`
    },    
  ];

  return Gonrin.View.extend({
    template: manage_posts_tpl,
    container: "#manage_post_container",
    render: function () {
      const self = this;
      let card_html = '';
      for (let i = 0; i < view_data.length; i++) {
        const element = view_data[i];
        let item_html = self.gen_card_html(element);
        card_html = card_html + item_html;
      }
      card_html = `<div class="row">` + card_html + '</div>';
      self.$el.find(self.container).append(card_html);
       
      self.$el.find('[data-link]').click(function () {
        let link = this.dataset.link;
        self.getApp().getRouter().navigate(link);
      });
    },
    gen_card_html: function (obj = null) {
      if (!obj) {
        return '';
      }
      const self = this;
      let html_ = `<div class="col-md-4 loader">
          <div class="white-box form-horizontal form-material" data-link="${obj?.link || ''}">
            <h4 class="box-title"><a href="#${obj?.link || ''}">${obj?.title || ''}</a></h4>
            <div class="row ml-4">
              <p>
                ${obj?.description || ''}                
              </p>
            </div>
          </div>
        </div>`;
      return html_;
    },
  });
});
