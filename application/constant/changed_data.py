TABLE = '''<table style="border-collapse: collapse;border-spacing: 0; width: 100%;
    height: 100%; border: 1px double #b3b3b3;">
    <tbody>
        <tr>
            <td style="min-width: 2em; padding: .4em; border: 1px solid #bfbfbf;">
                <p style="text-align:center; font-weight: bold;">Field</p>
            </td>
            <td style="min-width: 2em; padding: .4em; border: 1px solid #bfbfbf;">
                <p style="text-align:center; font-weight: bold;">Old value</p>
            </td>
            <td style="min-width: 2em; padding: .4em; border: 1px solid #bfbfbf;">
                <p style="text-align:center; font-weight: bold;">New value</p>
            </td>
        </tr>
        {{ table_content or '' }}
    </tbody>
</table>'''

STYLE = '''<style>
        .table table {
            border-collapse: collapse;
            border-spacing: 0;
            width: 100%;
            height: 100%;
            border: 1px double #b3b3b3;
        }
        .table table td,
        .table table th {
            min-width: 2em;
            padding: .4em;
            border: 1px solid #bfbfbf;
        }
    </style>'''
