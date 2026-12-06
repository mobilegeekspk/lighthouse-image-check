<?php
/**
 * Plugin Name:       MG Image Check
 * Plugin URI:        https://www.mobilegeeks.pk/lighthouse-image-check/
 * Description:       Free in-browser tool: checks images against PageSpeed's "Improve image delivery" rules and makes smaller WebP/AVIF copies that pass. Images never leave the visitor's device. Shortcode: [mg_image_check].
 * Version:           1.0.2
 * Requires at least: 5.7
 * Requires PHP:      7.4
 * Author:            Mobile Geeks Pakistan
 * Author URI:        https://www.mobilegeeks.pk/
 * Text Domain:       mg-image-check
 * License:           MIT
 * License URI:       https://opensource.org/licenses/MIT
 *
 * @package MGImageCheck
 */

defined( 'ABSPATH' ) || exit;

define( 'MGIC_VERSION', '1.0.2' );
define( 'MGIC_URL', plugin_dir_url( __FILE__ ) );

final class MGIC_Plugin {

	const SHORTCODE = 'mg_image_check';

	const SCRIPTS = array(
		'mgic-core' => 'mgic-core.js',
		'mgic-ui'   => 'mgic-ui.js',
	);

	private static $schema_done = false;

	public static function init() {
		add_action( 'wp_enqueue_scripts', array( __CLASS__, 'register' ), 5 );
		add_action( 'wp_enqueue_scripts', array( __CLASS__, 'enqueue_style_early' ), 20 );
		add_shortcode( self::SHORTCODE, array( __CLASS__, 'shortcode' ) );
		add_filter( 'script_loader_tag', array( __CLASS__, 'script_tag' ), 10, 2 );
		// WP Rocket: the tool draws its HTML with JavaScript, so keep its CSS and scripts out of
		// "Remove unused CSS" and "Delay JavaScript execution".
		add_filter( 'rocket_rucss_external_exclusions', array( __CLASS__, 'rocket_css_exclusions' ) );
		add_filter( 'rocket_rucss_safelist', array( __CLASS__, 'rocket_safelist' ) );
		add_filter( 'rocket_delay_js_exclusions', array( __CLASS__, 'rocket_js_exclusions' ) );
		// WP Rocket keeps its minified copies after a plugin update, so visitors would get old scripts.
		add_filter( 'rocket_exclude_js', array( __CLASS__, 'rocket_minify_exclusions' ) );
	}

	public static function register() {
		wp_register_style( 'mgic', MGIC_URL . 'assets/mgic.css', array(), MGIC_VERSION );
		$prev = array();
		foreach ( self::SCRIPTS as $handle => $file ) {
			wp_register_script( $handle, MGIC_URL . 'assets/' . $file, $prev, MGIC_VERSION, true );
			$prev = array( $handle );
		}
	}

	public static function enqueue_style_early() {
		if ( is_singular() ) {
			$post = get_post();
			if ( $post && has_shortcode( (string) $post->post_content, self::SHORTCODE ) ) {
				wp_enqueue_style( 'mgic' );
			}
		}
	}

	public static function script_tag( $tag, $handle ) {
		if ( isset( self::SCRIPTS[ $handle ] ) && false === strpos( $tag, 'nowprocket' ) ) {
			$tag = str_replace( '<script ', '<script nowprocket data-no-optimize="1" data-no-defer="1" ', $tag );
		}
		return $tag;
	}

	public static function rocket_minify_exclusions( $list ) {
		$list   = (array) $list;
		$list[] = wp_parse_url( MGIC_URL, PHP_URL_PATH ) . 'assets/(.*).js';
		return $list;
	}

	public static function rocket_css_exclusions( $list ) {
		$list   = (array) $list;
		$list[] = '/mg-image-check/assets/mgic.css';
		return $list;
	}

	public static function rocket_safelist( $list ) {
		$list   = (array) $list;
		$list[] = '.mgic-(.*)';
		return $list;
	}

	public static function rocket_js_exclusions( $list ) {
		$list   = (array) $list;
		$list[] = '/mg-image-check/assets/(.*).js';
		return $list;
	}

	/**
	 * [mg_image_check plugin_url="https://…/image-optimizer/" schema="1"]
	 */
	public static function shortcode( $atts ) {
		$atts = shortcode_atts(
			array(
				'plugin_url' => '',
				'schema'     => '1',
			),
			$atts,
			self::SHORTCODE
		);
		wp_enqueue_style( 'mgic' );
		wp_enqueue_script( 'mgic-ui' );

		$attrs = '';
		$plug  = $atts['plugin_url'] ? esc_url_raw( $atts['plugin_url'] ) : '';
		if ( $plug ) {
			$attrs .= ' data-plugin-url="' . esc_url( $plug ) . '"';
		}
		$html  = '<div class="mgic-root"' . $attrs . '>';
		$html .= '<noscript><p>' . esc_html__( 'This tool needs JavaScript. The rule it checks: PageSpeed flags an image when its file is larger than width × height × 2/12 bytes by more than 4 KB.', 'mg-image-check' ) . '</p></noscript>';
		$html .= '</div>';

		if ( '1' === (string) $atts['schema'] && ! self::$schema_done && is_singular() ) {
			self::$schema_done = true;
			$html             .= self::schema( get_permalink() );
		}
		return $html;
	}

	public static function schema( $url ) {
		$data = array(
			'@context'            => 'https://schema.org',
			'@type'               => 'WebApplication',
			'name'                => 'Lighthouse Image Check',
			'url'                 => $url,
			'description'         => 'Free in-browser tool that checks whether PageSpeed Insights will flag an image under "Improve image delivery" and makes a smaller WebP or AVIF copy that passes. Images never leave the device.',
			'applicationCategory' => 'DeveloperApplication',
			'operatingSystem'     => 'Any',
			'isAccessibleForFree' => true,
			'softwareVersion'     => MGIC_VERSION,
			'offers'              => array( '@type' => 'Offer', 'price' => '0', 'priceCurrency' => 'PKR' ),
			'publisher'           => array( '@type' => 'Organization', 'name' => get_bloginfo( 'name' ), 'url' => home_url( '/' ) ),
		);
		return wp_get_inline_script_tag( wp_json_encode( $data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_HEX_TAG ), array( 'type' => 'application/ld+json' ) );
	}
}

MGIC_Plugin::init();
